/** S06 — the in-room op62 room-title banner (`GameFrame_drawTitle @0x4f978`,
 *  `GameFrame_loadTitleImg @0x4fbe0`). The APK loads a SEPARATE
 *  `s/SPR_TITLESPR` + `i/MGR_TITLESPR` bank (9 children, 16 actions) and an
 *  `i/IMG_TITLEBACK` card; the port used the title-screen `i/MGR_TITLE`
 *  container child = state byte and never loaded a bank the painter could
 *  resolve. These tests run the production `describeHudTitleBannerDraw` /
 *  `paintRoP3HudTitleBanner` with the staged VFS art.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  describeHudTitleBannerDraw, paintRoP3HudTitleBanner, ROP3_HUD_BANNER,
  createRoP3TitleBannerCellState, rop3TitleBannerDrawCell, commitRoP3TitleBannerCell,
} from '../src/render/rop3/hud.js';
import { drawSpriteCell3 } from '../src/render/rop3/sprite.js';
import { rop3Css565, rop3Expand565 } from '../src/render/rop3/prim565.js';

const css565Word = (word) => {
  const [r, g, b] = rop3Expand565(word);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
};
import { bankChildren, makeCanvas, spriteRecord } from './helpers/rop3-s06-assets.js';

const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

function art() {
  const images = bankChildren('i/MGR_TITLESPR');
  return {
    banks: {
      'i/MGR_TITLESPR': images,
      'i/IMG_TITLEBACK': bankChildren('i/IMG_TITLEBACK'),
    },
    sprites: { TITLESPR: spriteRecord('s/SPR_TITLESPR') },
    spriteImages: { TITLESPR: images },
    font: null,
  };
}

function litInside(canvas, x, y, w, h) {
  let n = 0;
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      const xx = x + col; const yy = y + row;
      if (xx < 0 || yy < 0 || xx >= canvas.W || yy >= canvas.H) continue;
      if (canvas.px[(yy * canvas.W + xx) * 4 + 3] > 0) n += 1;
    }
  }
  return n;
}

test('S06-01: the banner uses s/SPR_TITLESPR action 2*floor(+1 after state 6) and the sequential cell', () => {
  const B = ROP3_HUD_BANNER;
  assert.equal(B.record, 'i/MGR_TITLESPR', 'GameFrame_loadTitleImg @0x4fc04 loads i/MGR_TITLESPR (@0x9ff18)');
  assert.equal(B.sprite, 's/SPR_TITLESPR', 'and s/SPR_TITLESPR (@0x9ff08)');
  const step2 = describeHudTitleBannerDraw({ step: 2, floor: 2, cell: 0, lcd: LCD });
  const spr2 = step2.find((o) => o.kind === 'sprite');
  assert.ok(spr2, 'state 2 emits the room-banner sprite');
  assert.equal(spr2.sprite, 'TITLESPR');
  assert.equal(spr2.action, 4, '[em+0x41d] = 2*floor @0x4fc44-58; drawTitle passes it unchanged for state<=6 @0x4f9ac');
  assert.equal(spr2.cell, 0, 'SP_drawSprite draws [spr+0x40] then post-increments @0x4faf0/@0x4fb24');
  const step7 = describeHudTitleBannerDraw({ step: 7, floor: 2, cell: 5, lcd: LCD });
  assert.equal(step7.find((o) => o.kind === 'sprite').action, 5, 'state>6 adds 1 without storing it back @0x4f9ac');
  assert.equal(step7.find((o) => o.kind === 'sprite').cell, 5, 'sequential cell is passed through');

  const assets = art();
  const canvas = makeCanvas(240, 400);
  const dimOnly = paintRoP3HudTitleBanner(canvas, step2.filter((o) => o.kind === 'fillBlend'), assets);
  const full = makeCanvas(240, 400);
  const audit = paintRoP3HudTitleBanner(full, step2, assets);
  assert.deepEqual(audit.missing, [], 'the real MGR_TITLESPR bank resolves');
  assert.equal(audit.painted, dimOnly.painted + 1, 'dim + the banner sprite');
  let changed = 0;
  for (let i = 0; i < canvas.px.length; i += 1) if (canvas.px[i] !== full.px[i]) changed += 1;
  assert.ok(changed > 0, 'the banner sprite lands pixels on the dimmed room');

  // The requested cell is drawn verbatim (no first-non-empty substitution):
  // the shared sprite plan is the same drawSpriteCell3 call the painter makes.
  const rec = assets.sprites.TITLESPR;
  const frame = drawSpriteCell3(rec, [{ children: assets.spriteImages.TITLESPR.map((c) => ({ width: c.width, height: c.height })) }],
    { action: 4, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12, firstFrame: false });
  assert.equal(frame.drawnCell, 0, 'native SP_drawSprite keeps the requested cell word');
  assert.ok(frame.parts.length > 0, 'the shipped action-4 cell 0 has parts');
});

test('S06-01: one cell advance per native step; same-step repaints keep the drawn cell', () => {
  const assets = art();
  const state = createRoP3TitleBannerCellState();
  const painted = [];
  // Three host repaints for each native VM step 2..6 (rAF paints between the
  // 50 ms VM frames): the native word advances once per frame/step.
  for (let step = 2; step <= 6; step += 1) {
    for (let repaint = 0; repaint < 3; repaint += 1) {
      const cell = rop3TitleBannerDrawCell(state, step);
      const ops = describeHudTitleBannerDraw({ step, floor: 0, cell, lcd: LCD });
      const audit = paintRoP3HudTitleBanner(makeCanvas(240, 400), ops, assets);
      const sprite = audit.images.find((i) => i.kind === 'sprite');
      assert.ok(sprite, `step ${step} draws the banner sprite`);
      painted.push(sprite.cell);
      commitRoP3TitleBannerCell(state, step, sprite.drawnCell);
    }
  }
  assert.deepEqual(painted, [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4],
    'GameFrame_drawTitle @0x4faf0/@0x4fb20-24: draw the sequential cell, store return+1 once per rendered native frame');
});

test('S06-01: the advance uses the cell SP_drawSprite actually returned (clamped to 0)', () => {
  const state = createRoP3TitleBannerCellState();
  const ops = describeHudTitleBannerDraw({ step: 2, floor: 0, cell: 0xff, lcd: LCD });
  const audit = paintRoP3HudTitleBanner(makeCanvas(240, 400), ops, art());
  const sprite = audit.images.find((i) => i.kind === 'sprite');
  assert.equal(sprite.drawnCell, 0, 'SP_drawSprite @0x8afc4-@0x8aff4 clamps an out-of-range cell to 0');
  commitRoP3TitleBannerCell(state, 2, sprite.drawnCell);
  assert.equal(rop3TitleBannerDrawCell(state, 3), 1, 'the stored word is the RETURN + 1, never 0xff+1');
});

test('S06-02: the titleback card runs GM_DrawEffect blend slot 6 (packed 565)', () => {
  const assets = art();
  const step = 9;
  const ops = describeHudTitleBannerDraw({ step, floor: 1, cell: 7, lcd: LCD })
    .filter((o) => o.kind === 'titleBack');
  assert.equal(ops.length, 1);
  const back = ops[0];
  assert.equal(back.blend, 6, 'GameFrame_drawTitle @0x4fa6c mov r2,#6 -> str [sp,#0x24]');
  // Shipped card pixel (90,0) = 565 0xffbe; descriptor alpha 0xff; over a
  // 0x2110 destination DM_SetBlendingTable565 mode 6 yields 0x2910.
  const canvas = makeCanvas(240, 400);
  const dx = back.x + 90; const dy = back.y;
  canvas.fillStyle = css565Word(0x2110);
  canvas.fillRect(dx, dy, 1, 1);
  const audit = paintRoP3HudTitleBanner(canvas, ops, assets);
  assert.deepEqual(audit.missing, []);
  const d = (dy * 240 + dx) * 4;
  const word = ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
  assert.equal(word, 0x2910, 'mode 6 over 0x2110 with src 0xffbe = 0x2910 (DM_SetBlendingTable565 mode 6)');
});

test('S06-02: states 9..16 draw the 164x126 i/IMG_TITLEBACK card at (CX-0x65-((16-state)>>1), CY-0x42)', () => {
  const assets = art();
  for (let step = 9; step <= 16; step += 1) {
    const ops = describeHudTitleBannerDraw({ step, floor: 1, cell: step - 2, lcd: LCD });
    const back = ops.find((o) => o.kind === 'titleBack');
    assert.ok(back, `state ${step} draws the titleback card`);
    assert.equal(back.record, 'i/IMG_TITLEBACK', 'GameFrame_loadTitleImg @0x4fc18');
    assert.equal(back.x, 120 - 0x65 - ((16 - step) >> 1), 'x = CX-0x65-((16-state)>>1) @0x4fab0-@0x4fac0');
    assert.equal(back.y, 200 - 0x42, 'y = CY-0x42 @0x4fac4');
    assert.equal(back.blend, 6, 'GameFrame_drawTitle @0x4fa6c mov r2,#6 -> [sp,#0x24] blend mode 6');
    assert.equal(back.alpha255, 255, 'GameFrame_drawTitle @0x4fa74 mov r2,#0xff -> [sp,#0x28] alpha 255');
    assert.equal(ops.at(-1), back, 'native order: fill, sprite, then titleback @0x4fa14-@0x4facc');
    const canvas = makeCanvas(240, 400);
    const canvasBase = makeCanvas(240, 400);
    paintRoP3HudTitleBanner(canvasBase, ops.filter((o) => o.kind !== 'titleBack'), assets);
    const audit = paintRoP3HudTitleBanner(canvas, ops, assets);
    assert.equal(audit.painted, 3, 'dim + sprite + titleback (no room title in this plan)');
    assert.deepEqual(audit.missing, []);
    let changed = 0;
    for (let i = 0; i < canvas.px.length; i += 1) if (canvas.px[i] !== canvasBase.px[i]) changed += 1;
    assert.ok(changed > 0, `state ${step}: the card lands pixels`);
  }
  // Native pixel parity check for blend mode 6:
  // Pre-seed destination pixel at screen (106, 134) with RGB565 6404 (RGB: [24, 32, 33]).
  // Shipped i/IMG_TITLEBACK at card (90, 0) has RGB (255, 247, 247) = 565 65470.
  // In state 9, card lands at (16, 134), so card (90, 0) lands at screen (106, 134).
  // Native blend mode 6 (GameFrame_drawTitle @0x4fa6c) over 6404 yields 565 8452 (RGB: 33, 32, 33).
  const seeded = makeCanvas(240, 400);
  const pxIdx = (134 * 240 + 106) * 4;
  seeded.px[pxIdx] = 24; seeded.px[pxIdx + 1] = 32; seeded.px[pxIdx + 2] = 33; seeded.px[pxIdx + 3] = 255;
  const ops9 = describeHudTitleBannerDraw({ step: 9, floor: 1, cell: 7, lcd: LCD });
  paintRoP3HudTitleBanner(seeded, ops9.filter((o) => o.kind === 'titleBack'), assets);
  const r9 = seeded.px[pxIdx]; const g9 = seeded.px[pxIdx + 1]; const b9 = seeded.px[pxIdx + 2];
  const p565 = ((r9 >> 3) << 11) | ((g9 >> 2) << 5) | (b9 >> 3);
  assert.equal(p565, 8452, 'native RGB565 blend mode 6 over dest 6404 yields 8452, not 65470');
  assert.equal(describeHudTitleBannerDraw({ step: 8, lcd: LCD }).find((o) => o.kind === 'titleBack'), undefined, 'no card before state 9');
  assert.equal(describeHudTitleBannerDraw({ step: 17, lcd: LCD }).find((o) => o.kind === 'titleBack'), undefined, 'no card at state 17');
});

test('S06-25: the room caption is an HF_DrawPixel 565 pen (opaque at 255, raw-RGB fade otherwise)', () => {
  // One 16x11 glyph pixel at the pen origin (KOREAN_COLS/ROWS shape).
  const bytes = new Uint8Array(22);
  bytes[0] = 0x80; // row 0, leftmost column
  const glyph = { kind: 'korean', index: 0, unicode: '가', bytes, advance: 11 };
  const font = {
    font: { glyphForChar: () => glyph },
    layout: (text, opts) => ({
      pages: [{ lines: [{ width: 11, lineIndex: 0, items: [{ kind: 'glyph', char: '가', x: 0, drawX: 0, color: opts.defaultColor }] }] }],
    }),
    drawPage: () => { throw new Error('the caption must use the 565 pixel path'); },
  };
  const assets = { ...art(), font };
  const cases = [
    // [step, HF_SetAlpha byte, expected expanded RGB after the native rule]
    [10, 255, [206, 195, 165]], // opaque: packed 0xce14 (raw 0xccc1a2 through 565)
    [7, 30, [49, 48, 132]], // fade: raw(204,193,162)*30 + 0x2110 dst *225, truncated to 565
    [8, 80, null],
    [17, 50, null],
  ];
  for (const [step, byte, expected] of cases) {
    const ops = describeHudTitleBannerDraw({ step, roomTitle: '지하 1층', lcd: LCD })
      .filter((o) => o.kind === 'centerText');
    assert.equal(ops.length, 1, `state ${step} draws the room title`);
    assert.equal(ops[0].alphaByte, byte, `HF_SetAlpha byte for state ${step} @0x4fb44/0x4fb50/0x4fb88`);
    assert.equal(ops[0].color, '#cec3a5', 'the audit keeps the expanded 565 pen (0xccc1a2 packs to 0xce14)');
    assert.equal(ops[0].rawColor, '#ccc1a2', 'the fade arm mixes the RAW HF_SetColor bytes');
    const canvas = makeCanvas(240, 400);
    canvas.fillStyle = css565Word(0x2110);
    canvas.fillRect(0, 0, 240, 400);
    const audit = paintRoP3HudTitleBanner(canvas, ops, assets);
    assert.equal(audit.painted, 1);
    const left = ops[0].x - 6; // line.width 11 -> Math.round(5.5) = 6
    const d = (ops[0].y * 240 + left) * 4;
    const got = [canvas.px[d], canvas.px[d + 1], canvas.px[d + 2]];
    if (expected) assert.deepEqual(got, expected, `state ${step}: HF_DrawPixel @0x640c4-@0x64124`);
    else assert.notDeepEqual(got, [0, 0, 0], `state ${step}: the fade lands a pixel`);
  }
});
