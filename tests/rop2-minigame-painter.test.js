/** RoP2 minigame PAINTER tests — `src/render/rop2/minigame.js`. Frame order,
 *  the CONSTANT origin (120,200) with centre-anchored backdrops, per-slot
 *  geometry and the fail-closed validator, all pinned to native addresses
 *  (MiniGame_Render @0x68620; _resolved-unknowns.md §minigame-ctx-geometry /
 *  §minigame-digi-geometry). Art is FAKED from contract.ART_CHILD_SIZES numeric
 *  dims only — no raster is ever opened, no DOM involved.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { MINIGAME_ORIGIN, IMB_FRAME_SIZE, centerAnchorTopLeft, ART_CHILD_SIZES, WASH_ALPHA_PCT } from '../src/game/rop2/minigames/contract.js';
import { rop2AlphaPct, rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';
import { glyphX } from '../src/game/rop2/minigames/timing.js';
import { DIGI_DK_X as DIGI_DK_X_, DIGI_DK_Y as DIGI_DK_Y_ } from '../src/game/rop2/minigames/digi.js';
import {
  describeRoP2MinigameDraw, validateRoP2MinigameArt, paintRoP2Minigame,
  ROP2_MINI_POPUP, DIGI_FLAG_FLASH,
} from '../src/render/rop2/minigame.js';
import { rop2Css565 } from '../src/render/rop2/prim565.js';

/* --------------------------------------------- fake art from manifest dims */
function fakeAssets() {
  const images = {};
  for (const [name, sizes] of Object.entries(ART_CHILD_SIZES)) {
    images[name] = sizes.map(([w, h], i) => ({ width: w, height: h, __name: name, __child: i }));
  }
  images['mt/IMG_M_05'] = [{ width: 240, height: 400, __name: 'mt/IMG_M_05', __child: 0 }];
  const fakeCell = Object.freeze({ partCount: 0, parts: [], box: null });
  const sprite = () => ({
    name: 'fake',
    header: { flagsByte: 0, hasCollision: false, tableLen: 0, table: [], actionCount: 28 },
    actions: Array.from({ length: 28 }, () => ({
      dirCount: 1, empty: false, dirs: [{ cells: Array.from({ length: 8 }, () => fakeCell) }],
    })),
  });
  return {
    images,
    sprites: { 's/SPR_MINI_00_0': sprite(), 's/SPR_MINI_04_0': sprite() },
    spriteImages: { 'i/IMG_MINI_00_0': images['i/IMG_MINI_00_0'], 'i/IMG_MINI_04_0': images['i/IMG_MINI_04_0'] },
    texts: { 't/T_MINI': true },
  };
}

const BACK_IDX = [-1, 0, 1, 1, -1, 3, -1, 5, -1, -1]; // observed op20 pairs (spec-port Step 1)
const ctxFor = (slot) => ({
  0: { answer: [1, 2, 3, 4] }, 1: { answer: [1, 2, 3, 4], rng: (lo) => lo }, 2: {}, 3: { answer: [9, 6, 1], rng: (lo) => lo },
  4: { rng: (lo) => lo }, 5: { answer: [-1, -1, -1, -1] }, 6: { rng: (lo) => lo }, 7: {}, 8: { rng: (lo) => lo }, 9: { rng: (lo) => lo },
}[slot]);
const envFor = (slot) => ({
  backImgIdx: BACK_IDX[slot], mapBackImgIdx: 5,
  texts: { entries: new Proxy({}, { get: (_, k) => `S${k}`, has: () => true }) },
});

/* ------------------------------------------------------- frame order test */
test('frame order = MiniGame_Render @0x68620 (black → roomBack → wash 0x50 → hud → imb → content → popup/timer)', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    assert.equal(plan.draws[0].op, 'blackFill'); // 0x6867c FillRectRGB(0,0,240,400)
    assert.deepEqual({ x: plan.draws[0].x, y: plan.draws[0].y, w: plan.draws[0].w, h: plan.draws[0].h }, { x: 0, y: 0, w: 240, h: 400 });
    assert.equal(plan.draws[1].op, 'roomBack');   // 0x68694 DrawImage(ctx+0x20) at the ORIGIN, flag 0x12
    assert.equal(plan.draws[1].anchor, 0x12);
    assert.deepEqual({ x: plan.draws[1].ax, y: plan.draws[1].ay }, { x: 120, y: 200 }); // centre point, NOT a top-left
    assert.equal(plan.draws[2].op, 'wash');       // 0x686dc FULL-SCREEN 0x50
    // _alpha-scales.md: DM_FillRectAlphaRGB @0x33d14 takes a PERCENT
    // (×255/100 divide at 0x33d64..0x33de0, NO clamp) — 0x50 is 80 → 0.8.
    // Domain travels in the FIELD NAME; the old bare-alpha fraction is gone.
    assert.equal(plan.draws[2].alphaPct, 0x50);
    assert.equal(rop2AlphaPct(plan.draws[2].alphaPct), 0.8);
    assert.notEqual(rop2AlphaPct(plan.draws[2].alphaPct), 0x50 / 0xff); // catches the old /0xff (0.314)
    assert.ok(!('alpha' in plan.draws[2]), 'no legacy bare-alpha field on the wash op');
    assert.deepEqual({ x: plan.draws[2].x, y: plan.draws[2].y, w: plan.draws[2].w, h: plan.draws[2].h }, { x: 0, y: 0, w: 240, h: 400 });
    assert.equal(plan.draws[3].op, 'hud');        // 0x686f0 GameFrame_drawUI (host-owned)
    const hasImb = BACK_IDX[slot] !== -1;
    if (hasImb) {
      assert.equal(plan.draws[4].op, 'imb');
      assert.equal(plan.draws[4].src, `imb/IMG_MB_${String(BACK_IDX[slot]).padStart(2, '0')}`);
      assert.equal(plan.draws[4].anchor, 0x12);
      assert.deepEqual({ x: plan.draws[4].ax, y: plan.draws[4].ay }, { x: 120, y: 200 });
    } else {
      assert.notEqual(plan.draws[4].op, 'imb'); // backIdx −1 changes ONLY this
    }
    const tail = plan.draws[plan.draws.length - 1];
    assert.equal(tail.op, 'popup'); // intro card while popup==intro
    assert.equal(plan.popup, 'intro');
  }
});

test('THE origin is the CONSTANT (120,200) for every slot — the imb top-left (33,97) falls out of the anchor', () => {
  // §ctx-geometry: ox/oy = DM_Initialize @0x37e6c/0x37e64, never per-slot;
  // drawing the imb (174×206) centre-anchored at the origin yields (33,97).
  for (const slot of [1, 2, 3, 5, 7, 4, 6, 8, 9]) {
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    assert.deepEqual({ ox: plan.origin.ox, oy: plan.origin.oy }, { ox: 120, oy: 200 }, `slot ${slot} origin`);
  }
  assert.deepEqual({ ...centerAnchorTopLeft(IMB_FRAME_SIZE.w, IMB_FRAME_SIZE.h) }, { x: 33, y: 97 });
});

test('play tail = roomTimer readout (GameFrame_drawTimer(1) @0x687a8), popup tail otherwise', () => {
  const plan = describeRoP2MinigameDraw(stepMiniGame(createMiniGame(2, {}), KEY.OK).state, envFor(2));
  assert.equal(plan.draws[plan.draws.length - 1].op, 'roomTimer');
});

test('content ops carry (ox,oy) translation; tail popup carries cited tMiniBase', () => {
  const bases = [0, 0, 10, 10, 20, 25, 30, 35, 20, 30]; // DrawPopUp 0x65760..0x65790
  for (let slot = 0; slot <= 9; slot += 1) {
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    for (const d of plan.draws) {
      if (d.op === 'imageClip' || d.op === 'rect' || d.op === 'roundRect' || d.op === 'image' || d.op === 'sprite' || d.op === 'strokeRect' || d.op === 'fillBlend' || d.op === 'effectImage' || d.op === 'effectClip' || d.op === 'finger' || d.op === 'pressFlash' || d.op === 'cursor') {
        assert.equal(d.ox, 120, `slot ${slot} ${d.op} ox`);
        assert.equal(d.oy, 200, `slot ${slot} ${d.op} oy`);
      }
    }
    const tail = plan.draws[plan.draws.length - 1];
    assert.equal(tail.tMiniBase, bases[slot]);
    assert.equal(tail.y, 200 + ROP2_MINI_POPUP.intro.yRel); // intro frame at oy−0x5c (0x657c8)
    assert.equal(tail.h, ROP2_MINI_POPUP.intro.h);
  }
});

test('popup card geometry pinned (DrawPopUp @0x6573c; colours Step 16)', () => {
  assert.equal(ROP2_MINI_POPUP.titleRgb, '#b67f4f');  // HF_SetColor 0x00b67f4f
  assert.equal(ROP2_MINI_POPUP.dividerRgb, '#343434'); // 0x00343434
  assert.equal(ROP2_MINI_POPUP.wrapW, 140);            // description wrap 0x8c
  assert.equal(ROP2_MINI_POPUP.introBodyRgb, '#ab9576'); // intro body line 1 HF_SetColor 0xab9576 @0x65904
  assert.equal(ROP2_MINI_POPUP.lineStep, 16);          // HEIGHT_HAN 11 + 5 (0x659ac)
  // drawPopupFrame_XYWH @0x62520 is a PERCENT entry (_alpha-scales.md): the
  // native 0x50 @0x657fc is 80 → 0.8, NOT the old 0x50/0xff = 0.314.
  // title/divider = card y + 0x11 / + 0x1e for BOTH cards (0x657d0/0x657d4).
  assert.deepEqual({ ...ROP2_MINI_POPUP.intro }, { x: 0, yRel: -0x5c, w: 240, h: 0xb9, alphaPct: 0x50, titleYRel: -0x4b, dividerYRel: -0x3e, bodyDy: 0x14, body2Dy: 10, arrowYRel: 0x4d });
  assert.deepEqual({ ...ROP2_MINI_POPUP.result }, { x: 0, yRel: -0x24, w: 240, h: 0x3d, alphaPct: 0x50, titleYRel: -0x13, dividerYRel: -0x06, bodyDy: 6, arrowYRel: 0x0b });
  assert.equal(rop2AlphaPct(ROP2_MINI_POPUP.intro.alphaPct), 0.8);
  assert.notEqual(rop2AlphaPct(ROP2_MINI_POPUP.intro.alphaPct), 0x50 / 0xff);
});

/* ------------------------------------------------------ per-slot geometry */
test('Ana content (0x67784): strip = IMG_MINI_00 CHILD 1 clips at 10·digit, rows y=−0x18+0x15i, x=−0xe', () => {
  let st = startPlay2(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  st = stepMiniGame(st, KEY.RIGHT).state; // digits[0]=1, mode 1 spinner
  const ops = describeRoP2MinigameDraw(st, envFor(1)).draws.filter((d) => d.op === 'imageClip' || d.op === 'sprite');
  const clips = ops.filter((d) => d.op === 'imageClip');
  // while spinning the CURSOR row's strip is skipped (0x678f8..0x67908) —
  // the spin sprite stands in for it
  assert.equal(clips.length, 3);
  clips.forEach((d, j) => {
    const i = j + 1;
    assert.equal(d.src, 'i/IMG_MINI_00');
    assert.equal(d.child, 1);
    assert.equal(d.x, -0xe);
    assert.equal(d.y, -0x18 + 0x15 * i);
    assert.equal(d.clipX, 0);
    // DM_DrawImageClip r3 = WIDTH (`mov r3,#0xa` @0x67830), [sp] = HEIGHT
    // (`mov ip,#0xc / str ip,[sp]` @0x67808) — ten 10×12 cells of the 100×12 strip
    assert.deepEqual([d.w, d.h], [10, 12]);
  });
  const spin = ops.find((d) => d.op === 'sprite');
  assert.equal(spin.src, 's/SPR_MINI_00_0');
  assert.equal(spin.x, -0xb);
  assert.equal(spin.y, -0x13);
});
function startPlay2(slot, ctx) { return stepMiniGame(createMiniGame(slot, ctx), KEY.OK).state; }

test('Ana settled marks (0x678b4..0x678ec): children 0 @ (−0x19) and 2 @ (+2) after submit', () => {
  let st = startPlay2(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  st = stepMiniGame(st, KEY.OK).state; // submit arms mode 2 (0x685c8)
  const verdictFrame = describeRoP2MinigameDraw(st, envFor(1));
  assert.equal(verdictFrame.popup, 'failure', 'the renderer verdict (0x67958) and the card share one frame');
  assert.equal(verdictFrame.draws.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_00').length, 0, 'no marks on the verdict frame');
  st = stepMiniGame(st, { nowMs: 1, frames: 2 }).state; // verdict frame + one settled frame (mode −1)
  const imgs = describeRoP2MinigameDraw(st, envFor(1)).draws.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_00');
  assert.deepEqual(imgs.map((d) => d.child).sort(), [0, 2]);
  assert.deepEqual(imgs.map((d) => d.x).sort((a, b) => a - b), [-0x19, 0x2]);
  // move-back-means gating on an invented mode 3: Ana_Render draws these for EVERY mode outside {0,1,2} — cmp #1/bls @0x67880 + cmp #2/beq @0x67888 fall-through @0x67890 — idle (0xff) included; the >= 3 gate lost them from the live lock (audit ana-settled-marks-missing-in-idle, F3). The idle-frame proof rides tests/rop2-audit-F3-minigames.test.js.
});

test('Digi content (0x675fc + RESOLVED overlays): child 6 strip 12-px clips + CENTER press flash', () => {
  let st = startPlay2(2, {});
  st = stepMiniGame(st, 0x39).state; // '9' → entered AND the press token (last=9)
  st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // consume flash (one frame @0x675e8)
  st = stepMiniGame(st, 0x36).state; // '6' entered; last=6 → flash again
  const draws = describeRoP2MinigameDraw(st, envFor(2)).draws;
  const clips = draws.filter((d) => d.op === 'imageClip');
  assert.equal(clips.length, 2);
  assert.deepEqual(clips.map((d) => d.x), [13, 26]); // 13·(3−2+i)
  assert.deepEqual(clips.map((d) => d.clipX), [12 * 8, 12 * 5]); // 12·(digit−1)
  clips.forEach((d) => {
    assert.equal(d.child, 6);
    assert.equal(d.y, -48);
    assert.deepEqual([d.w, d.h], [12, 16]);
  });
  const flash = draws.find((d) => d.op === 'pressFlash');
  assert.equal(flash.digit, 6); // LAST pressed key owns the flash
  assert.equal(flash.child, 3); // 25×25 (0x651a0 mov r1,#3)
  assert.equal(flash.anchor, 0x12); // CENTER (0x651f0)
  assert.equal(flash.x, DIGI_DK_X_[(6 - 1) % 3] - 1); // x = ox−1+DK_X[col]
  assert.equal(flash.y, DIGI_DK_Y_[Math.floor((6 - 1) / 3)] + 1); // y = oy+1+DK_Y[row]
});

test('Digi finger hints render for slot 3 from the FIRST frame (_resolved §digi: the hint IS the answer)', () => {
  const st = startPlay2(3, { answer: [5, 7, 3], rng: (lo) => lo });
  const fingers = describeRoP2MinigameDraw(st, envFor(3)).draws.filter((d) => d.op === 'finger');
  assert.equal(fingers.length, 3);
  assert.deepEqual(fingers.map((f) => f.digit), [5, 7, 3]);
  // child = d%3 (5→2, 7→1, 3→0) — NOT the column — anchor 0x12
  assert.deepEqual(fingers.map((f) => f.child), [2, 1, 0]);
  assert.ok(fingers.every((f) => f.anchor === 0x12 && f.blendMode === 0x0b && f.alpha255 === 0xff));
  // row-2 (7) rotated 90°, row-2 (3 is row 0) not; row split by digit VALUE:
  assert.equal(fingers.find((f) => f.digit === 7).rot, 0x5a);
  assert.equal(fingers.find((f) => f.digit === 3).rot, 0);
  assert.equal(fingers.find((f) => f.digit === 5).mirror, 0x08); // row1 mirror
});

test('Digi flag flashes bind to the OK/CLR art children (Press(0x64)/Press(0x65) 0x67714/0x67738)', () => {
  assert.deepEqual({ ...DIGI_FLAG_FLASH[0x64] }, { src: 'i/IMG_MINI_02', child: 5, x: 0x0a, y: 0x36, anchor: 0x09, mirror: 0x10, rot: 0 }); // 25×14 OK
  assert.deepEqual({ ...DIGI_FLAG_FLASH[0x65] }, { src: 'i/IMG_MINI_02', child: 4, x: -0x0d, y: 0x38, anchor: 0x09, mirror: 0x10, rot: 0 }); // 20×11 CLR
});

test('Clock content (0x64e94 RESOLVED): three whole-cell y-indexed blits on a slot ladder', () => {
  const draws = describeRoP2MinigameDraw(createMiniGame(5, ctxFor(5)), envFor(5)).draws;
  const cells = draws.filter((d) => d.op === 'effectImage');
  // unset store = 0xFF bytes → the `cmp #0` guards PASS → all three cells draw
  // at s8(−1) positions, one pitch row ABOVE the base (faithful 0xFF quirk).
  assert.equal(cells.length, 3);
  assert.deepEqual(cells.map((c) => c.child), [0, 1, 2]);
  assert.equal(cells[0].y, -0x42 + 11 * (-1 - 1));
  assert.equal(cells[1].y, -0x42 + 22 * (-1 - 1));
  assert.equal(cells[2].y, -0x42 + 11 * (-1 - 1));
  // a zero byte SKIPS its cell (AK0[2]===0, AK0[3]===0 → only cell 0 draws):
  const one = describeRoP2MinigameDraw(createMiniGame(5, { answer: [1, 2, 0, 0] }), envFor(5)).draws.filter((d) => d.op === 'effectImage');
  assert.equal(one.length, 1);
});

test('Clock resolved cells with a live code: cells 1 & 2 follow AK0[2]/AK0[3] independently', () => {
  const st = createMiniGame(5, { answer: [1, 2, 3, 4] });
  const cells = describeRoP2MinigameDraw(st, envFor(5)).draws.filter((d) => d.op === 'effectImage');
  assert.equal(cells.length, 3);
  const [c0, c1, c2] = cells;
  assert.deepEqual([c0.child, c0.x], [0, -0x2a]);
  assert.equal(c0.y, -0x42 + 11 * 11); // v = (1===1?10:0)+2 = 12 → y = −0x42+11·(12−1) = 55
  assert.deepEqual([c1.child, c1.x], [1, 0x04]);
  assert.equal(c1.y, -0x42 + 22 * 2); // pitch 22 @0x65084
  assert.deepEqual([c2.child, c2.x], [2, 0x17]); // bare ox @0x64fe4 + add #0x17 @0x65040
  // move-back-means -0x13: that value wrongly chained cell 0's `sub r3,#0x2a` @0x64f00 onto cell 2's BARE `ldrsh r5,[r3,#0x48]` @0x64fe4 (audit clock-cell2-wrong-x, F3).
  assert.equal(c2.y, -0x42 + 11 * 3);
});

test('Timing content (0x66118): panel 169×35 at (−0x53,+0x19); glyph row y=+0x36 pitch 0x1a; keypad 12×29×27; STIMER box', () => {
  let st = createMiniGame(8, { rng: (lo, hi) => hi }); // slot 8 = the 5-glyph arm (0x67bd8); all glyphs value 11 ('#')
  st = stepMiniGame(st, KEY.OK).state;
  const draws = describeRoP2MinigameDraw(st, envFor(8)).draws;
  // GM_DrawEffect with [sp+0x1c] = 3 → blend 3 (multiply) @0x661a4
  const panel = draws.find((d) => d.op === 'effectImage' && d.src === 'i/IMG_MINI_04');
  assert.deepEqual({ x: panel.x, y: panel.y, blendMode: panel.blendMode, anchor: panel.anchor }, { x: -0x53, y: 0x19, blendMode: 3, anchor: 9 });
  const glyphs = draws.filter((d) => d.op === 'sprite');
  assert.equal(glyphs.length, 5);
  glyphs.forEach((d, i) => {
    assert.equal(d.action, i === 0 ? 2 * 11 + 1 : 2 * 11); // current(0x6631c +1) / pending(0x66270 2·v)
    assert.equal(d.x, glyphX(5, i)); // −13·len + 26·i (0x6617c / 0x662cc add r4,#0x1a)
    assert.equal(d.y, 0x36);
  });
  assert.equal(glyphs[1].x - glyphs[0].x, 26);
  const keys = draws.filter((d) => d.op === 'effectImage' && d.src === 'i/IMG_MINI_04_T');
  assert.equal(keys.length, 12);
  keys.forEach((d, i) => {
    assert.equal(d.child, i);
    assert.equal(d.x, -0x2d + 31 * (i % 3)); // == the twelve touch zones
    assert.equal(d.y, -0x43 + 29 * ((i / 3) | 0));
  });
  // countdown = STIMER, NOT 04_T (refutes old module): tens / ones / cell 10,
  // 7×9 clips (width/11 @0x65dd4) at x, x+6, x+13 from (0x54, −0x5c) (0x65ddc/0x65de0)
  const strip = draws.filter((d) => d.op === 'effectClip' && d.src === 'i/IMG_STIMER');
  assert.deepEqual(strip.map((d) => [d.x, d.y, d.w, d.h, d.clipX]), [[0x54, -0x5c, 7, 9, 7 * 4], [0x54 + 6, -0x5c, 7, 9, 0], [0x54 + 13, -0x5c, 7, 9, 70]]); // 40 s
  const box = draws.find((d) => d.op === 'roundRect' && d.w === 22);
  assert.deepEqual({ x: box.x, y: box.y, h: box.h, r: box.r }, { x: 0x50, y: -0x60, h: 17, r: 4 }); // 0x65d54..0x65da0
});

test('Timing HP bar: red fill width = trunc(hp·74/10) (Timing_drawHp @0x64da0)', () => {
  const draws = describeRoP2MinigameDraw(createMiniGame(8, { rng: (lo) => lo }), envFor(8)).draws;
  // DM_DrawRectRGB(ox−0x5f, oy−0x5a, 0x4c, 5, 0x161616) (0x64dcc/0x64dd0/0x64de0)
  const outline = draws.find((d) => d.op === 'strokeRect' && d.w === 0x4c);
  assert.deepEqual({ x: outline.x, y: outline.y, h: outline.h, color: outline.color }, { x: -0x5f, y: -0x5a, h: 5, color: 0x161616 });
  const rects = draws.filter((d) => d.op === 'rect');
  assert.deepEqual(rects.map((d) => [d.x, d.y, d.h, d.color]), [[-0x5e, -0x59, 3, 0x3b3b3b], [-0x5e, -0x59, 3, 0x510808]]);
  assert.equal(rects[0].w, 74);
  assert.equal(rects[1].w, 74); // hp 10 → 74
});

test('Balance content (0x67214): panel/bars/ticks/box/buttons + drawTimer cursor at (pos, oy+0x3a) anchor 9', () => {
  const draws = describeRoP2MinigameDraw(createMiniGame(6, ctxFor(6)), envFor(6)).draws;
  // child 1 (204×12) is the 17-frame GAUGE clip beside the readout, not a track
  // (0x66b8c Gbm_getWidth /17, 0x66c74 y−2, x = digitsX + 2·7 + 5)
  const gauge = draws.find((d) => d.op === 'effectClip' && d.src === 'i/IMG_MINI_06');
  assert.deepEqual({ child: gauge.child, x: gauge.x, y: gauge.y, w: gauge.w, h: gauge.h }, { child: 1, x: 0x30 + 19, y: -0x5d - 2, w: 12, h: 12 });
  assert.equal(gauge.clipX, 0); // paused at the full 10 s → frame 17 + trunc(−17) = 0
  const panel = draws.find((d) => d.op === 'roundRect' && d.w === 127);
  assert.deepEqual({ x: panel.x, y: panel.y, h: panel.h, r: panel.r }, { x: -0x41, y: 0x40, h: 11, r: 5 });
  const bars = draws.filter((d) => d.op === 'rect');
  assert.ok(bars.some((d) => d.y === 0x43 && d.w === 30 && d.color === 0x660c0c)); // zoneStart lead-in
  assert.ok(bars.some((d) => d.y === 0x43 && d.w === 54 && d.color === 0x515149)); // hold zone (0x67574/0x67578)
  assert.ok(bars.some((d) => d.y === 0x47 && d.w === 54));                          // second bar row
  // each row is red | grey | red — the third segment at −0x3a+zs+zw (0x6730c / 0x673e4)
  assert.ok(bars.some((d) => d.y === 0x43 && d.x === -0x3a + 30 + 54 && d.w === 30 && d.color === 0x660c0c));
  assert.ok(bars.some((d) => d.y === 0x47 && d.x === -0x3a + 30 + 54 && d.w === 30 && d.color === 0x660c0c));
  assert.equal(bars.filter((d) => d.h === 1).length, 6);
  // ticks 1×3 at oy+0x44 (0x67314 `add sb,sl,#4`)
  assert.ok(bars.some((d) => d.w === 1 && d.h === 3 && d.x === -0x3a && d.y === 0x44));
  assert.ok(bars.some((d) => d.w === 1 && d.h === 3 && d.x === 0x37 && d.y === 0x44));
  const box = draws.find((d) => d.op === 'roundRect' && d.w === 42);
  assert.deepEqual({ x: box.x, y: box.y, h: box.h, r: box.r }, { x: 0x2a, y: -0x62, h: 17, r: 4 }); // 0x673e8
  const strip = draws.filter((d) => d.op === 'effectClip' && d.src === 'i/IMG_STIMER');
  assert.deepEqual(strip.map((d) => [d.x, d.y, d.clipX]), [[0x30, -0x5d, 7], [0x30 + 6, -0x5d, 0], [0x30 + 13, -0x5d, 70]]); // "10" + cell 10, drawTimer(ox+0x30, oy−0x5d) @0x6742c
  const buttons = draws.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_06_T');
  assert.equal(buttons.length, 2); // THE TWO BUTTONS (0x67448/0x674e0), not a countdown strip
  assert.deepEqual(buttons.map((d) => [d.child, d.x, d.y]).sort((a, b) => a[1] - b[1]), [[0, -0x3a, 0x4c], [1, 0x10, 0x4c]]);
  const cursor = draws.find((d) => d.op === 'cursor');
  assert.equal(cursor.src, 'i/IMG_MINI_06'); // the 7×7 FIRST child is the cursor
  assert.equal(cursor.child, 0);
  assert.equal(cursor.anchor, 0x09); // TOP-LEFT (0x66d24 mov r0,#9)
  assert.equal(cursor.x, 0); // initial pos = 0 (ox-relative; 0x67afc)
  assert.equal(cursor.y, 0x3a); // @0x66d44 add r4,r4,#0x40 then @0x66d64 sub r4,r4,#6
});

test('Puzzle content (0x666e8): 16 tiles from i/IMG_MINI_07 at 34-grid (−0x44,−0x53); 8-rect cursor LAST; held fill OVERLAYS the held tile', () => {
  let st = startPlay2(7, {});
  st = stepMiniGame(st, KEY.DOWN).state; // cursor 4
  st = stepMiniGame(st, KEY.RIGHT).state; // cursor 5
  st = stepMiniGame(st, KEY.OK).state; // pick up held=5
  const draws = describeRoP2MinigameDraw(st, envFor(7)).draws;
  const tiles = draws.filter((d) => d.op === 'effectImage');
  assert.equal(tiles.length, 16); // swapCmd≠2 (@0x667ac bne @0x667b4): ALL 16 tiles blit while held
  // move-back-means 15: hiding the held tile (the old `continue` at puzzle.js:89) invented a skip that Puzzle_Render only ever takes on the swapCmd==2 apply frame (0x667bc..0x667d4) — and there it blanks cursor AND held with no band (audit puzzle-held-tile-hidden-and-band-invented, F3).
  tiles.forEach((d) => {
    assert.equal(d.src, 'i/IMG_MINI_07');
    assert.equal(d.alpha255, 0xff); // opaque effect BYTE; the old 0x64 was the SCALE arg
    assert.ok(!('alpha' in d), 'no bare alpha field');
  });
  const byIndex = new Map(tiles.map((d) => [d.child, d]));
  const gridOf = (i) => ({ x: -0x44 + 34 * (i % 4), y: -0x53 + 34 * ((i / 4) | 0) });
  for (const i of [0, 3, 15]) {
    const t = tiles.find((d) => d.x === gridOf(i).x && d.y === gridOf(i).y);
    assert.ok(t, `tile cell ${i} drawn at its zone grid position`);
  }
  assert.ok(byIndex.size >= 15);
  assert.ok(tiles.some((d) => d.x === gridOf(5).x && d.y === gridOf(5).y), 'the held cell keeps its tile every normal frame');
  // Puzzle_drawCursor @0x65598, tail-called AFTER the tile loop (0x6692c):
  // eight DM_FillRectBlendingRGB mode 4 rects, 0x848484 outer then 0x3d3d3d inner
  const cursor = draws.filter((d) => d.op === 'fillBlend' && d.mode === 4);
  const g = gridOf(5);
  assert.deepEqual(cursor.map((d) => [d.x - g.x, d.y - g.y, d.w, d.h, d.rgb]), [
    [0, 0, 34, 1, 0x848484], [0, 1, 1, 33, 0x848484], [33, 1, 1, 33, 0x848484], [1, 33, 32, 1, 0x848484],
    [1, 0, 32, 1, 0x3d3d3d], [1, 2, 1, 31, 0x3d3d3d], [32, 2, 1, 31, 0x3d3d3d], [2, 32, 30, 1, 0x3d3d3d],
  ]);
  const lastTileAt = draws.map((d) => d.op).lastIndexOf('effectImage');
  assert.ok(draws.indexOf(cursor[0]) > lastTileAt, 'cursor over every tile (audit P2-PUZZLE-CURSOR-ORDER)');
  const fillAt = draws.findIndex((d) => d.op === 'fillBlend' && d.mode === 3);
  const heldTileAt = draws.findIndex((d) => d.op === 'effectImage' && d.x === gridOf(5).x && d.y === gridOf(5).y);
  assert.ok(heldTileAt >= 0 && fillAt > heldTileAt, 'the held fill blits AFTER the held tile (draw tail @0x66870..0x668a8)');
  const fill = draws[fillAt];
  // 34×34 multiply (0x668c4 mode 3 / 0x668c8 w 0x22 / 0x668d4 h 0x22) — audit P2-PUZZLE-HELD-FILL
  assert.deepEqual({ x: fill.x, y: fill.y, rgb: fill.rgb, w: fill.w, h: fill.h }, { ...gridOf(5), rgb: 0x717171, w: 34, h: 34 });
});

/* ------------------------------------------------------------ validator --- */
test('validator passes for all ten slots with complete art', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    const assets = fakeAssets();
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    assert.equal(validateRoP2MinigameArt(plan, assets), true, `slot ${slot}`);
  }
});

test('validator FAILS CLOSED on missing / wrong-size / missing-sprite / missing-text art', () => {
  const full = fakeAssets();
  const plan7 = describeRoP2MinigameDraw(createMiniGame(7, {}), envFor(7));
  const noTiles = { ...full, images: { ...full.images } };
  delete noTiles.images['i/IMG_MINI_07'];
  assert.throws(() => validateRoP2MinigameArt(plan7, noTiles), /i\/IMG_MINI_07/);

  const wrongSize = { ...full, images: { ...full.images, 'i/IMG_STIMER': [{ width: 80, height: 9 }] } }; // the 7-px cells (width/11) depend on it
  const plan6 = describeRoP2MinigameDraw(createMiniGame(6, ctxFor(6)), envFor(6));
  assert.throws(() => validateRoP2MinigameArt(plan6, wrongSize), /IMG_STIMER\[0\] 80x9 != 77x9/);

  const noSprite = { ...full, sprites: {} };
  const plan4 = describeRoP2MinigameDraw(createMiniGame(4, { rng: (lo) => lo }), envFor(4));
  assert.throws(() => validateRoP2MinigameArt(plan4, noSprite), /sprite s\/SPR_MINI_04_0/);

  const noText = { ...full, texts: {} };
  assert.throws(() => validateRoP2MinigameArt(plan7, noText), /t\/T_MINI/);

  const noImb = { ...full, images: { ...full.images } };
  delete noImb.images['imb/IMG_MB_00'];
  const plan1 = describeRoP2MinigameDraw(createMiniGame(1, ctxFor(1)), envFor(1));
  assert.throws(() => validateRoP2MinigameArt(plan1, noImb), /imb\/IMG_MB_00/);
});

test('plan rejects non-state input (fail-closed describe)', () => {
  assert.throws(() => describeRoP2MinigameDraw(null), TypeError);
  assert.throws(() => describeRoP2MinigameDraw({}), TypeError);
});

/* -------------------------------------------------------------- painter --- */
function recordingCtx() {
  const log = [];
  const state = { fillStyle: '#000', globalAlpha: 1, strokeStyle: '', lineWidth: 1 };
  const ctx = {
    save: () => log.push(['save']), restore: () => log.push(['restore']),
    beginPath: () => {}, fill: () => log.push(['fill', state.fillStyle, state.globalAlpha]),
    roundRect: (x, y, w, h, r) => log.push(['roundRect', x, y, w, h, r]),
    rect: (x, y, w, h) => log.push(['rect', x, y, w, h]),
    fillRect: (x, y, w, h) => log.push(['fillRect', x, y, w, h, state.fillStyle, state.globalAlpha]),
    drawImage: (img, ...rest) => log.push(['drawImage', (img && img.__name) || 'surface', ...rest]),
    translate: (x, y) => log.push(['translate', x, y]),
    rotate: (rad) => log.push(['rotate', rad]),
    scale: (sx, sy) => log.push(['scale', sx, sy]),
    stroke: () => log.push(['stroke']),
    moveTo: () => {}, lineTo: () => {},
  };
  Object.defineProperty(ctx, 'fillStyle', { get: () => state.fillStyle, set: (v) => { state.fillStyle = v; } });
  Object.defineProperty(ctx, 'globalAlpha', { get: () => state.globalAlpha, set: (v) => { state.globalAlpha = v; } });
  Object.defineProperty(ctx, 'strokeStyle', { get: () => state.strokeStyle, set: (v) => { state.strokeStyle = v; } });
  Object.defineProperty(ctx, 'lineWidth', { get: () => state.lineWidth, set: (v) => { state.lineWidth = v; } });
  return { ctx, log };
}

test('paint replays the plan: black 240×400 first, wash at 0x50/255, content translated by the CONSTANT origin', () => {
  const assets = fakeAssets();
  const plan = describeRoP2MinigameDraw(createMiniGame(4, { rng: (lo) => lo }), envFor(4));
  const { ctx, log } = recordingCtx();
  const audit = paintRoP2Minigame(ctx, plan, assets);
  // (this recording context cannot read pixels, so the blend-3 panel falls
  // back to a plain blit — the audit says so)
  assert.equal(audit.images.find((i) => i.src === 'i/IMG_MINI_04').how, 'fallback');
  assert.deepEqual(log[1], ['fillRect', 0, 0, 240, 400, '#000000', 1]); // first op after save
  const wash = log.find((e) => e[0] === 'fillRect' && e[6] === 0.8);
  assert.ok(wash, 'full-screen wash at EFFECTIVE 0.8 (percent 0x50) — fails under the old /0xff (0.314) expression');
  assert.ok(!log.some((e) => e[0] === 'fillRect' && e[6] === 0x50 / 0xff), 'no site paints at the legacy 0x50/0xff fraction');
  // content translated: the 169×35 panel draws at (ox−0x53, oy+0x19) = (37,219)
  assert.ok(log.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_MINI_04' && e[2] === 120 - 0x53 && e[3] === 200 + 0x19));
  assert.equal(audit.popup, 'intro');
  // move-back-means placeholders: the plan used to park 'hud'/'roomTimer' as
  // unpainted host placeholders; MiniGame_Render draws BOTH every frame —
  // GameFrame_drawUI bl @0x686f0 and GameFrame_drawTimer(1) tail-jump
  // @0x6879c..0x687a8 (audits minigame-hud-not-painted /
  // minigame-room-timer-not-painted, F3) — so the painter paints them now.
  assert.deepEqual(audit.placeholders, [], 'no host placeholders left in the minigame plan');
});

test('paint centre-anchors BOTH backdrops at (120,200): imb 174×206 → top-left (33,97); room 240×400 → (0,0)', () => {
  const assets = fakeAssets();
  const plan = describeRoP2MinigameDraw(createMiniGame(1, ctxFor(1)), envFor(1)); // backIdx 0
  const { ctx, log } = recordingCtx();
  paintRoP2Minigame(ctx, plan, assets);
  assert.ok(log.some((e) => e[0] === 'drawImage' && e[1] === 'imb/IMG_MB_00' && e[2] === 33 && e[3] === 97),
    'imb top-left = (120 − 174>>1, 200 − 206>>1) — the (33,97) that is NOT an origin');
  assert.ok(log.some((e) => e[0] === 'drawImage' && e[1] === 'mt/IMG_M_05' && e[2] === 0 && e[3] === 0),
    'room mt 240×400 centre-anchor → (0,0)');
});

test('paint honours the RESOLVED digi overlay transforms: finger row-1 mirrors, row-2 rotates 90°, digits CENTER-anchored', () => {
  const assets = fakeAssets();
  const st = startPlay2(3, { answer: [2, 5, 8], rng: (lo) => lo });
  const { ctx, log } = recordingCtx();
  const plan = describeRoP2MinigameDraw(st, envFor(3));
  validateRoP2MinigameArt(plan, assets);
  paintRoP2Minigame(ctx, plan, assets);
  const saves = log.filter((e) => e[0] === 'save').length;
  assert.ok(saves >= 3, 'each TRANSFORMED overlay blit (mirror 0x08 / rot 0x5a) opens its own save');
  assert.ok(log.some((e) => e[0] === 'scale' && e[1] === -1), 'row-1 finger (5) horizontally mirrored (mirror 0x08)');
  assert.ok(log.some((e) => e[0] === 'rotate' && Math.abs(e[1] - Math.PI / 2) < 1e-9), 'row-2 finger (8) rotated 90° (rot 0x5a)');
  const fingerDraws = log.filter((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_MINI_02');
  assert.ok(fingerDraws.length >= 3, 'three 22×22 finger cells blit');
});

test('paint never crashes on a settled frame of ANY slot (intro+play) with complete art', () => {
  const assets = fakeAssets();
  for (let slot = 0; slot <= 9; slot += 1) {
    for (const phase of ['intro', 'play', 'submit']) {
      let st = createMiniGame(slot, ctxFor(slot));
      if (phase !== 'intro') st = stepMiniGame(st, KEY.OK).state;
      if (phase === 'submit' && (slot === 1 || slot === 2 || slot === 3)) {
        st = stepMiniGame(st, KEY.OK).state; // submit with wrong code → result popup
      }
      const { ctx } = recordingCtx();
      const plan = describeRoP2MinigameDraw(st, envFor(slot));
      validateRoP2MinigameArt(plan, assets);
      const audit = paintRoP2Minigame(ctx, plan, assets);
      assert.ok(audit.painted >= 0);
    }
  }
});

test('paint popup card: intro style-1 frame at (0, oy−0x5c, 240×0xb9) and the three-piece divider at oy−0x3e', () => {
  const assets = fakeAssets();
  const plan = describeRoP2MinigameDraw(createMiniGame(2, {}), envFor(2));
  const { ctx, log } = recordingCtx();
  paintRoP2Minigame(ctx, plan, assets);
  // MenuFrame_drawPopupFrame_XYWH(0, oy−0x5c, lcdW, 0xb9, mode 1, 0x50%): the
  // shared style-1 bands (top 3 rows, body h−6, bottom 3 rows) at 0.8
  const y0 = 200 - 0x5c;
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === y0 && e[3] === 240 && e[4] === 1 && e[6] === 0.8), 'top band row');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === y0 + 3 && e[3] === 240 && e[4] === 0xb9 - 6 && e[6] === 0.8), 'body band');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[2] === y0 + 0xb9 - 1 && e[4] === 1), 'bottom band row');
  // divider 0x65880..0x658d8: (ox−0x32, dY, 1×3), (ox−0x31, dY+1, 0x61×1), (ox+0x30, dY, 1×3), 0x343434 opaque
  const dY = 200 - 0x3e;
  for (const [x, y, w, h] of [[120 - 0x32, dY, 1, 3], [120 - 0x31, dY + 1, 0x61, 1], [120 + 0x30, dY, 1, 3]]) {
    // DM_FillRectRGB stores the packed 565 word: 0x343434 paints its quantised ink
    assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === x && e[2] === y && e[3] === w && e[4] === h && e[5] === rop2Css565('#343434') && e[6] === 1), `divider piece ${x},${y} ${w}×${h}`);
  }
  const pop = plan.draws[plan.draws.length - 1];
  // body 1 tan at dY+0x14; body 2 white at dY+0x14+10+lines·16 (the 'S11'
  // stand-in text is one line at wrap 0x8c → HF_GetLineCount = 1)
  assert.deepEqual(pop.bodies.map((b) => [b.text, b.x, b.y, b.color, b.mode, b.wrap]), [
    ['S11', 120, dY + 0x14, '#ab9576', 'H2', 0x8c],
    ['S12', 120, dY + 0x14 + 10 + 16, '#ffffff', 'H2', 0x8c],
  ]);
  assert.deepEqual({ x: pop.arrow.x, y: pop.arrow.y }, { x: 240 - 0x14, y: 200 + 0x4d }); // drawDnArrow(lcdW−0x14, oy+0x4d) @0x65ae8
});

test('result card (DrawPopUp @0x65a30): title oy−0x13, divider oy−6, body dY+6 single-line centre, arrow oy+0xb', () => {
  let st = startPlay2(2, {});
  st = stepMiniGame(st, KEY.OK).state; // empty code → failure on the renderer frame
  st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state;
  assert.equal(st.popup, 'failure');
  const pop = describeRoP2MinigameDraw(st, envFor(2)).draws.at(-1);
  assert.equal(pop.op, 'popup');
  assert.deepEqual({ y: pop.y, h: pop.h, titleY: pop.titleY, dividerY: pop.dividerY }, { y: 200 - 0x24, h: 0x3d, titleY: 200 - 0x13, dividerY: 200 - 6 });
  assert.deepEqual(pop.bodies.map((b) => [b.text, b.x, b.y, b.color, b.mode]), [['S14', 120, 200 - 6 + 6, '#ffffff', 'H']]); // base 10 + 4 (loss)
  assert.deepEqual({ x: pop.arrow.x, y: pop.arrow.y }, { x: 240 - 0x14, y: 200 + 0x0b });
});

test('S13-05: popup title and H-mode result texts center with native HF width accumulator (HF_GetWidth2 @0x523fc)', () => {
  // Disassembly: HF_GetWidth2 @0x523fc initializes width accumulator to 1 for non-empty text.
  // HF_DrawTextAnchorH @0x55f78..0x55f8c subtracts (width >> 1).
  // At center x=120:
  // "아날로그 자물쇠" (advance 83, odd): width = 84 -> x = 120 - 42 = 78 (port used to place at 79).
  // "순발력 측정" (advance 61, odd): width = 62 -> x = 120 - 31 = 89 (port used to place at 90).
  const log = [];
  const fakeFontAssets = {
    ...fakeAssets(),
    font: {
      font: {},
      layout: (text) => ({ pages: [{ lines: [{ text, width: 50 }] }] }),
      drawPage: (_ctx, _font, page, x, y) => {
        log.push({ text: page.lines[0].text, x, y });
      },
    },
  };
  // Slot 1 (tMiniBase 0): intro title is entries[0] "아날로그 자물쇠"
  const env1 = { ...envFor(1), texts: { entries: { 0: '아날로그 자물쇠' } } };
  const plan1 = describeRoP2MinigameDraw(createMiniGame(1, ctxFor(1)), env1);
  paintRoP2Minigame(recordingCtx().ctx, plan1, fakeFontAssets);
  assert.equal(log[0].x, 78, 'analog-lock title placed at x=78');

  // Slot 4 (tMiniBase 20): intro title is entries[20] "순발력 측정"
  const env4 = { ...envFor(4), texts: { entries: { 20: '순발력 측정' } } };
  const plan4 = describeRoP2MinigameDraw(createMiniGame(4, ctxFor(4)), env4);
  paintRoP2Minigame(recordingCtx().ctx, plan4, fakeFontAssets);
  assert.equal(log[1].x, 89, 'timing title placed at x=89');
});

test('ALPHA DOMAIN SWEEP — every alpha-bearing op in every slot plan validates through the guard, no bare `alpha` fields remain', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    for (const phase of ['intro', 'play', 'result']) {
      let st = createMiniGame(slot, ctxFor(slot));
      st = stepMiniGame(st, KEY.OK).state; // close intro
      if (phase === 'result' && [0, 1, 2, 3, 5].includes(slot)) st = stepMiniGame(st, KEY.OK).state; // submit/exit path
      const plan = describeRoP2MinigameDraw(st, envFor(slot));
      for (const d of plan.draws) {
        const keys = Object.keys(d).filter((k) => (k.endsWith('Pct') || k.endsWith('255')) && d[k] != null);
        assert.ok(!('alpha' in d) || d.alpha == null, `slot ${slot}/${phase} ${d.op}: legacy bare-alpha field`);
        if (keys.length > 0) {
          assert.equal(keys.length, 1, `slot ${slot}/${phase} ${d.op}: exactly one *Pct/*255 field`);
          const f = rop2AlphaFraction(d, `slot ${slot} ${d.op}`); // THROWS on out-of-domain values
          assert.ok(f >= 0 && f <= 1);
        }
      }
    }
  }
  // targeted domain re-pins (each line fails under the OLD /0xff reading):
  const washOp = describeRoP2MinigameDraw(createMiniGame(4, ctxFor(4)), envFor(4)).draws.find((d) => d.op === 'wash');
  assert.equal(rop2AlphaFraction(washOp), WASH_ALPHA_PCT / 100); // 0x50/100 = 0.8
  const bal = describeRoP2MinigameDraw(createMiniGame(6, ctxFor(6)), envFor(6)).draws;
  const panel = bal.find((d) => d.op === 'roundRect' && d.w === 127);
  assert.equal(panel.alphaPct, 0x50);                 // FillRoundRect sp[8] is PERCENT @0x6726c
  assert.equal(rop2AlphaFraction(panel), 0.8);
  assert.notEqual(rop2AlphaFraction(panel), 0x50 / 0xff);
  const box = bal.find((d) => d.op === 'roundRect' && d.w === 42);
  assert.equal(rop2AlphaFraction(box), 0.8);
  const keypads = bal.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_06_T');
  assert.equal(keypads.length, 2);
  const tiles = describeRoP2MinigameDraw(createMiniGame(7, {}), envFor(7)).draws.filter((d) => d.op === 'effectImage');
  assert.ok(tiles.every((d) => d.alpha255 === 0xff), 'puzzle tiles: effect BYTE 0xff (0x64 was scale)');
  assert.notEqual(tiles[0].alpha255, 0x64);
  const keys = describeRoP2MinigameDraw(createMiniGame(4, ctxFor(4)), envFor(4)).draws.filter((d) => d.op === 'effectImage' && d.src === 'i/IMG_MINI_04_T');
  assert.equal(keys.length, 12);
  assert.ok(keys.every((d) => d.alpha255 === 0xff), 'timing keypad cells: effect BYTE 0xff');
});
