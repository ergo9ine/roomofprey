/** RoP2 AUDIT F3 (pack-2 minigames) — proofs for the six verified findings of
 *  .analysis/rop2/FULL-AUDIT-P2-2026-09-21.md / V-P2-D-content.md:
 *    clock-cell2-wrong-x                  MiniGame_Clock_Render @0x64fe4/0x65040
 *    ana-settled-marks-missing-in-idle    MiniGame_Ana_Render @0x67880/@0x67958
 *    puzzle-held-tile-hidden-and-band     MiniGame_Puzzle_Render @0x667ac/@0x668a8
 *    minigame-hud-not-painted             MiniGame_Render @0x686f0 → GameFrame_drawUI @0x42b0c
 *    minigame-room-timer-not-painted      MiniGame_Render @0x6877c..0x687f8 → GameFrame_drawTimer(1) @0x45108
 *    painters-bake-240x400                MiniGame_Render reads _lcdG [+0x4c]/[+0x4e] live @0x6867c/0x686c8
 *  Proved by PLAN STATE and by RECORDED CANVAS CALLS (pixels as ops). Art is
 *  faked from manifest dims only; no raster and no DOM is touched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createMiniGame, stepMiniGame, renderMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { CLOCK_BOARD_GEOMETRY } from '../src/game/rop2/minigames/clock.js';
import { ART_CHILD_SIZES, MINIGAME_SCREEN } from '../src/game/rop2/minigames/contract.js';
import { timerHudOriginX, ROP2_TIMER_HUD } from '../src/render/rop2/room.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame, ROP2_MINI_HUD } from '../src/render/rop2/minigame.js';

const startPlay = (slot, ctx) => stepMiniGame(createMiniGame(slot, ctx), KEY.OK).state; // close the intro card

function fakeAssets() {
  const images = {};
  for (const [name, sizes] of Object.entries(ART_CHILD_SIZES)) {
    images[name] = sizes.map(([w, h], i) => ({ width: w, height: h, __name: name, __child: i }));
  }
  // host-owned rasters (GameFrame_loadRes @0x44ce8 loads i/IMG_SPACE under the same H>300 guard):
  images['i/IMG_SPACE'] = [{ width: 240, height: 24, __name: 'i/IMG_SPACE', __child: 0 }]; // manifest record 91
  images['i/IMG_TIMER'] = [{ width: 99, height: 13, __name: 'i/IMG_TIMER', __child: 0 }];  // 11 × 9-px cells
  return { images, banks: images, sprites: {}, spriteImages: {}, texts: { 't/T_MINI': true } };
}

function recordingCtx() {
  const log = [];
  const state = { fillStyle: '#000', globalAlpha: 1, strokeStyle: '', lineWidth: 1 };
  const ctx = {
    save: () => log.push(['save']), restore: () => log.push(['restore']),
    beginPath: () => {}, fill: () => {}, stroke: () => {}, moveTo: () => {}, lineTo: () => {},
    roundRect: () => {}, rect: () => {},
    fillRect: (x, y, w, h) => log.push(['fillRect', x, y, w, h, state.fillStyle, state.globalAlpha]),
    drawImage: (img, ...rest) => log.push(['drawImage', (img && img.__name) || 'surface', ...rest]),
    translate: (x, y) => log.push(['translate', x, y]),
    rotate: () => {},
    scale: (sx, sy) => log.push(['scale', sx, sy]),
  };
  Object.defineProperty(ctx, 'fillStyle', { get: () => state.fillStyle, set: (v) => { state.fillStyle = v; } });
  Object.defineProperty(ctx, 'globalAlpha', { get: () => state.globalAlpha, set: (v) => { state.globalAlpha = v; } });
  Object.defineProperty(ctx, 'strokeStyle', { get: () => state.strokeStyle, set: (v) => { state.strokeStyle = v; } });
  Object.defineProperty(ctx, 'lineWidth', { get: () => state.lineWidth, set: (v) => { state.lineWidth = v; } });
  return { ctx, log };
}

/* ================================================ clock-cell2-wrong-x === */
test('F3 clock-cell2-wrong-x — slot-5 cell 2 stands at ox+0x17 (bare [r3,#0x48] @0x64fe4 + add #0x17 @0x65040)', () => {
  assert.equal(CLOCK_BOARD_GEOMETRY.cell2.x, 0x17); // move-back-means -0x13: it chained cell 0's `sub r3,#0x2a` @0x64f00 onto cell 2
  const st = createMiniGame(5, { answer: [1, 2, 3, 4] });
  const cells = renderMiniGame(st).filter((o) => o.op === 'effectImage');
  const [c0, c1, c2] = cells;
  assert.deepEqual([c0.child, c0.x], [0, -0x2a]);
  assert.deepEqual([c1.child, c1.x], [1, 0x04]);
  assert.deepEqual([c2.child, c2.x], [2, 0x17]);
  // no collision: cell 2 sits 19 px RIGHT of cell 1 (23 − 4), not inside it
  assert.ok(c2.x > c1.x && c2.x - c1.x === 0x13, 'cell2 clears cell1 by 0x13 px');
  // absolute reference-plane x = ox + 0x17 = 143 (the audit's number), NOT 107
  const plan = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } });
  const painted = plan.draws.filter((d) => d.op === 'effectImage');
  assert.equal(painted.find((d) => d.child === 2).ox + painted.find((d) => d.child === 2).x, 143);
});

/* ============================================ ana-settled-marks-in-idle === */
test('F3 ana-settled-marks-missing-in-idle — the cursor-row marks draw at IDLE (mode −1 = 0xff passes the unsigned @0x67880 gate)', () => {
  let st = startPlay(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  assert.equal(st.mode, -1); // idle, NOT 0/1/2 → fall-through @0x67890
  let marks = renderMiniGame(st).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00');
  assert.deepEqual(marks.map((o) => o.child).sort(), [0, 2], 'the live lock shows the flanking bars');
  assert.deepEqual(marks.map((o) => o.x).sort((a, b) => a - b), [-0x19, 0x2]);
  assert.deepEqual(marks.map((o) => o.y).sort((a, b) => a - b), [-0x17, -0x17]);
  // spin frames (mode 0/1) draw them TOO: the @0x67880 `bls` enters the spin
  // branch 0x6790c, whose both exits (0x67954 settle / 0x679d4 after the
  // sprite) branch to the SAME mark block 0x67894 — only the submit frame
  // (mode 2, 0x67958 tail-calls SetPop) skips them.
  st = stepMiniGame(st, KEY.RIGHT).state;
  assert.equal(st.mode, 1);
  const spinOps = renderMiniGame(st);
  assert.equal(spinOps.filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 2, 'marks also while the wheel spins');
  assert.ok(spinOps.findIndex((o) => o.op === 'sprite') < spinOps.findIndex((o) => o.op === 'image'), 'spin sprite first, marks after (0x679c4 → 0x67894)');
  // settle and re-appear
  st = stepMiniGame(st, { nowMs: 9, frames: 99 }).state;
  assert.equal(st.mode, -1);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 2);
  // submit arms mode 2 (0x685c8); the NEXT renderer frame writes −1 (`mvn r2,#0 ;
  // strb r2,[r3]` @0x67958) — never a 3 — verdicts, and draws NO marks; every
  // later frame (under the result card) draws them again.
  const armed = stepMiniGame(st, KEY.OK).state;
  assert.equal(armed.mode, 2);
  const submitted = stepMiniGame(armed, { nowMs: 10, frames: 1 }).state;
  assert.equal(submitted.mode, -1);
  assert.ok(submitted.popup !== 'play');
  assert.equal(renderMiniGame(submitted).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 0, 'the verdict frame returns before the marks');
  const after = stepMiniGame(submitted, { nowMs: 11, frames: 1 }).state;
  assert.equal(renderMiniGame(after).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 2);
});

/* ==================================== puzzle-held-tile-hidden-and-band === */
test('F3 puzzle-held-tile-hidden-and-band-invented — held tile blits every frame, band overlays it, ONLY the swapCmd==2 apply frame blanks cursor+held (no band)', () => {
  let st = startPlay(7, {});
  st = stepMiniGame(st, KEY.DOWN).state; // cursor 4
  st = stepMiniGame(st, KEY.RIGHT).state; // cursor 5
  st = stepMiniGame(st, KEY.OK).state; // pick up: held = 5, swapCmd 0
  const heldTiles = renderMiniGame(st).filter((o) => o.op === 'effectImage');
  assert.equal(heldTiles.length, 16, '@0x667ac bne @0x667b4: ALL 16 tiles draw while swapCmd ≠ 2 (the old code hid the held one)');
  const gridOf = (i) => ({ x: -0x44 + 34 * (i % 4), y: -0x53 + 34 * ((i / 4) | 0) });
  assert.ok(heldTiles.some((o) => o.x === gridOf(5).x && o.y === gridOf(5).y), 'the carried cell still shows its tile');
  const ops = renderMiniGame(st);
  const bandAt = ops.findIndex((o) => o.op === 'fillBlend' && o.mode === 3);
  const heldAt = ops.findIndex((o, i) => o.op === 'effectImage' && o.x === gridOf(5).x && o.y === gridOf(5).y);
  assert.ok(bandAt > heldAt, 'the held-cell fill blits AFTER the tile (draw tail @0x66870 → guard @0x668a0 → body @0x668a8)');
  // DM_FillRectBlendingRGB(x, y, w r3=0x22, [sp]=h 0x22, [sp+4]=mode 3, [sp+8]=0x717171)
  // (0x668c4 `mov ip,#3` / 0x668c8 `mov r3,#0x22` / 0x668d4 `stm sp,{r3,ip,lr}`)
  assert.deepEqual({ x: ops[bandAt].x, y: ops[bandAt].y, w: ops[bandAt].w, h: ops[bandAt].h, rgb: ops[bandAt].rgb }, { ...gridOf(5), w: 0x22, h: 0x22, rgb: 0x717171 }); // literal 0x717171 @0x66940
  // second OK: the swapCmd==2 command frame — cursor (5) AND held (5… target is the cursor cell) blank, no band
  const moved = { ...st, cursor: 0 };
  const armed = stepMiniGame(moved, KEY.OK).state;
  assert.equal(armed.swapCmd, 2);
  const applyOps = renderMiniGame(armed);
  const applyTiles = applyOps.filter((o) => o.op === 'effectImage');
  assert.equal(applyTiles.length, 14, 'apply frame skips BOTH the cursor cell (@0x667c8) and the held cell (@0x667d4)');
  assert.equal(applyOps.filter((o) => o.op === 'fillBlend' && o.mode === 3).length, 0, 'the band guard @0x668a0 sees byte 2 → bne → NO band on the apply frame');
  assert.ok(!applyTiles.some((o) => o.x === gridOf(0).x && o.y === gridOf(0).y));
  assert.ok(!applyTiles.some((o) => o.x === gridOf(5).x && o.y === gridOf(5).y));
  // tick applies the swap (chagePuzzle @0x6669c runs after the loop @0x66910..0x66918)
  // and DECREMENTS the command (0x668f8 `sub r3,r3,#1`): 2 → 1, held −1; the
  // cmd-1 frame draws no cursor and decays to 0 (0x668f8 again).
  const applied = stepMiniGame(armed, { nowMs: 1, frames: 1 }).state;
  assert.equal(applied.swapCmd, 1);
  assert.equal(applied.held, -1);
  const settled = stepMiniGame(applied, { nowMs: 2, frames: 1 }).state;
  assert.equal(renderMiniGame(settled).filter((o) => o.op === 'fillBlend' && o.mode === 4).length, 0, 'no cursor on the cmd-1 frame');
  assert.equal(settled.swapCmd, 0);
  assert.equal(settled.held, -1);
});

/* ================================================= minigame-hud-painted === */
test('F3 minigame-hud-not-painted — step 4 @0x686f0 paints drawUI: black bars + the V-mirrored i/IMG_SPACE icon pair', () => {
  const st = createMiniGame(2, {});
  const plan = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } });
  const hud = plan.draws.find((d) => d.op === 'hud');
  assert.ok(hud && !hud.skipped);
  assert.deepEqual(hud.bars, [
    { x: 0, y: MINIGAME_SCREEN.H - 0x32, w: 240, h: 0x32, rgb: '#000000' }, // bottom first @0x42b60
    { x: 0, y: 0, w: 240, h: 0x32, rgb: '#000000' }, // top second @0x42b7c
  ]);
  assert.deepEqual(hud.icons.map((i) => [i.src, i.x, i.anchor, i.mirror]), [
    ['i/IMG_SPACE', 120, 0x11, 0x10], ['i/IMG_SPACE', 120, 0x11, 0x4],
  ]);
  const { ctx, log } = recordingCtx();
  const audit = paintRoP2Minigame(ctx, plan, fakeAssets());
  assert.ok(!audit.placeholders.includes('hud'), 'the hud op is no longer a placeholder');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === 350 && e[3] === 240 && e[4] === 50 && e[5] === '#000000'), 'bottom letterbox bar 0,350,240,50 @0x42b60');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === 0 && e[3] === 240 && e[4] === 50 && e[5] === '#000000'), 'top letterbox bar 0,0,240,50 @0x42b7c');
  const icons = log.filter((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_SPACE');
  assert.equal(icons.length, 2, 'the SOFTKEY ICON PAIR — the player-visible loss the verifier named — blits twice');
  assert.deepEqual(icons[0].slice(2), [0, 50 - 24], 'top icon at (120 − 240>>1, 0x32 − h=26) @0x42bf8 (rsb #0x32 of the height word)');
  assert.deepEqual(icons[1].slice(2), [0, 0], 'bottom blit is drawImage(0,0) INSIDE the flip transform');
  const mi = log.findIndex((e) => e[0] === 'scale' && e[1] === 1 && e[2] === -1);
  assert.ok(mi > 0);
  assert.deepEqual(log[mi - 1].slice(1), [0, 350 + 24], 'flip anchored so the V-mirrored icon occupies the rect y = lcdH − 0x32 @0x42c74');
  assert.ok(log.some((e) => e[0] === 'scale' && e[1] === 1 && e[2] === -1), 'the bottom icon is V-MIRRORED (effect mirror byte 4 @0x42c24, table: 4=V/8=H)');
  // @0x42b2c guard: lcdH ≤ 300 → drawUI paints NOTHING (not even the black bars)
  const wide = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, lcdW: 240, lcdH: 300 });
  const hudLow = wide.draws.find((d) => d.op === 'hud');
  assert.equal(hudLow.skipped, true);
  const { ctx: ctx2, log: log2 } = recordingCtx();
  paintRoP2Minigame(ctx2, wide, fakeAssets());
  assert.ok(!log2.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_SPACE'), 'no icons at H≤300');
  // host bank absent → the frame degrades silently (native loads it host-side; MiniGame_Render never fails without it)
  const { ctx: ctx3, log: log3 } = recordingCtx();
  const bare = paintRoP2Minigame(ctx3, plan, { images: {}, sprites: {}, texts: {} });
  assert.ok(!log3.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_SPACE'), 'absent art skips');
  assert.ok(!bare.placeholders.includes('hud'), 'skipping is NOT the old placeholder parking');
});

/* ================================================== minigame-hud-fade === */
// H-003: MiniGame_Render calls the SAME GameFrame_drawUI @0x42b0c (@0x686f0),
// which reads the SHARED _iSpaceFrm byte (@0xa1734: armed to 4 by an accepted
// hotspot OK @0x30e2c, stepped once per drawUI @0x42c8c). An OK accepted on
// the hotspot whose event chain opens a minigame therefore shows the
// 95/135/175/215 ramp on the minigame's first frames — never constant 255.
test('F3 minigame-hud-fade — the strip pair uses the LIVE _iSpaceFrm alpha, not a constant 255', () => {
  const st = createMiniGame(2, {});
  for (const [frm, alpha] of [[4, 95], [3, 135], [2, 175], [1, 215], [0, 255]]) {
    const hud = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, spaceFrm: frm }).draws.find((d) => d.op === 'hud');
    assert.ok(hud && !hud.skipped, `frm ${frm}: the hud op still paints`);
    assert.deepEqual(hud.icons.map((i) => i.alpha255), [alpha, alpha], `frm ${frm}: BOTH strips share the one drawUI alpha (-40*${frm}-1)&0xff`);
  }
  const def = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } }).draws.find((d) => d.op === 'hud');
  assert.deepEqual(def.icons.map((i) => i.alpha255), [255, 255], 'no counter = the steady opaque frame');
  const low = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, lcdW: 240, lcdH: 300, spaceFrm: 4 }).draws.find((d) => d.op === 'hud');
  assert.equal(low.skipped, true, 'the @0x42b2c H<=300 guard still skips the whole drawUI');
  // the painter honours the plan alpha on both blits
  const plan = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, spaceFrm: 4 });
  const seen = [];
  const paint = { globalAlpha: 1, fillStyle: '#000' };
  const actx = {
    save: () => {}, restore: () => {}, beginPath: () => {}, fill: () => {}, stroke: () => {},
    moveTo: () => {}, lineTo: () => {}, roundRect: () => {}, rect: () => {},
    fillRect: () => {},
    drawImage: (img, ...rest) => seen.push([(img && img.__name) || 'surface', paint.globalAlpha, ...rest]),
    translate: () => {}, rotate: () => {}, scale: () => {},
  };
  Object.defineProperty(actx, 'globalAlpha', { get: () => paint.globalAlpha, set: (v) => { paint.globalAlpha = v; } });
  Object.defineProperty(actx, 'fillStyle', { get: () => paint.fillStyle, set: (v) => { paint.fillStyle = v; } });
  paintRoP2Minigame(actx, plan, fakeAssets());
  const strips = seen.filter((e) => e[0] === 'i/IMG_SPACE');
  assert.equal(strips.length, 2, 'both strips still blit');
  assert.deepEqual(strips.map((e) => e[1]), [95 / 255, 95 / 255], 'both blits ride at the live fade alpha');
});

/* ============================================ minigame-room-timer-painted === */
test('F3 minigame-room-timer-not-painted — the PLAY tail blits the chapter countdown (drawTimer(1) tail-jump @0x6879c..0x687a8)', () => {
  const st = startPlay(2, {}); // popup 'play'
  const plan = describeRoP2MinigameDraw(st, {
    origin: { ox: 120, oy: 200 },
    roomTimer: { remainMs: 600_000, showY: 100 }, // host-resolved behind the @0x45124/@0x45140/@0x4514c guards (timed chapters 41/42/49/109)
  });
  const tail = plan.draws[plan.draws.length - 1];
  assert.equal(tail.op, 'roomTimer');
  assert.equal(tail.record, 'i/IMG_TIMER');
  assert.equal(tail.cells.length, 8, 'EIGHT digit cells — the @0x4533c..@0x4573c GM_DrawEffectClip sites');
  const originX = timerHudOriginX(240); // (W>>1) − 0x1e @0x45174-0x45184 — live, never baked
  tail.cells.forEach((c, i) => {
    assert.equal(c.x, originX + ROP2_TIMER_HUD.cellXOffsets[i]);
    assert.equal(c.y, 100 - ROP2_TIMER_HUD.originYdy); // showY − 0x13 @0x4523c
    assert.deepEqual([c.w, c.h, c.alpha255], [9, 13, 255]);
  });
  const { ctx, log } = recordingCtx();
  const audit = paintRoP2Minigame(ctx, plan, fakeAssets());
  const cells = log.filter((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_TIMER');
  assert.equal(cells.length, 8, 'the countdown is PAINTED on the minigame canvas');
  assert.deepEqual(cells[0].slice(2, 6), [9, 0, 9, 13], 'cell 0 clips digit 1 (600000 ms = 10:00 → minutesTens 1 → srcX 1·9) at 9×13');
  assert.ok(audit.placeholders.length === 0 && audit.text.some((t) => t.kind === 'roomTimer'));
  // guards: no roomTimer (timer off) → zero cells but the frame step still fires (native returns at @0x45124/@0x45140/@0x4514c)
  const off = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } }).draws.find((d) => d.op === 'roomTimer');
  assert.deepEqual(off.cells, []);
  const { ctx: ctx2, log: log2 } = recordingCtx();
  paintRoP2Minigame(ctx2, describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } }), fakeAssets());
  assert.ok(!log2.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_TIMER'), 'nothing blits while the chapter clock is off');
  // non-play tails draw the popup card instead (@0x687ac → DrawPopUp @0x6573c) — no roomTimer op at all
  assert.ok(!describeRoP2MinigameDraw(createMiniGame(2, {}), { origin: { ox: 120, oy: 200 } }).draws.some((d) => d.op === 'roomTimer'), 'intro tail is the popup');
});

/* =================================================== painters-bake-240x400 === */
test('F3 painters-bake-240x400 — blackFill/wash (and the HUD) follow the LIVE display words, 240×400 is only the reference fallback', () => {
  const st = createMiniGame(2, {});
  const ref = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } });
  assert.deepEqual([ref.draws[0].w, ref.draws[0].h], [240, 400], 'fallback = the documented _lcdG reference (DM_Initialize @0x37de8)');
  const alt = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, lcdW: 320, lcdH: 480 });
  assert.deepEqual([alt.draws[0].w, alt.draws[0].h], [320, 480], '0x6867c ldrsh [r6,#0x4e]/[r6,#0x4c]');
  const wash = alt.draws.find((d) => d.op === 'wash');
  assert.deepEqual([wash.w, wash.h], [320, 480], '0x686c8..0x686cc — the wash covers the display, not a baked 240×400');
  const hud = alt.draws.find((d) => d.op === 'hud');
  assert.deepEqual(hud.bars.map((b) => [b.y, b.w]), [[480 - 50, 320], [0, 320]], 'drawUI bars follow the live words too (0x42b24/0x42b40)');
  assert.deepEqual(hud.icons.map((i) => i.x), [160, 160], 'icon x = live half-width word [r4,#0x48]');
  const timer = describeRoP2MinigameDraw(startPlay(2, {}), { origin: { ox: 160, oy: 240 }, lcdW: 320, lcdH: 480, roomTimer: { remainMs: 60_000, showY: 120 } }).draws.find((d) => d.op === 'roomTimer');
  assert.equal(timer.cells[0].x, timerHudOriginX(320), 'timer originX = 320>>1 − 0x1e = 130 — never the baked 90');
});
