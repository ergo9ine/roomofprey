/** GameMenu_drawBack @0x47fd4 — the ANIMATED layers and their process globals.
 *
 *  Native word (libroomofprey2.arm32, read 2026-09-21):
 *  - entry 0x47fe8..0x48018: `_iSlowLineY` (@0xa1788, s16) — if it is below
 *    -0x6d (`cmn r2,#0x6d0000; bge`) it is reset to _lcdG.H, else decremented
 *    by one (`sub r2,r3,#1` @0x483b0); GameMenu_OnMsgOpen @0x4a020 seeds it to
 *    _lcdG.H (callers @0x3d464 / @0x4504c / @0x4a0e0 — all in-game);
 *    GameMenu_extern_init zeroes it (@0x4a2c4 slot).
 *  - 0x48020..0x48028 + 0x48384..0x483ac: `_iLineFrm` (@0xa1844, u8) steps
 *    on frames whose MainFrame word has bit 0 clear: `frm <= 0x62 ? frm+1 : 0`
 *    (the else arm stores r3 = 0).
 *  - 0x48034..0x48048: base = _bInGame ? Map_drawMap : MenuFrame_drawBack.
 *  - 0x48050..0x4807c: DM_FillRectBlendingRGB(0,0,W,H, mode 3, 0x3b5e41).
 *  - 0x480a0..0x480ec: pass A — floor(H/3) white PERCENT-10 rows at 3px pitch.
 *  - 0x480f0..0x48180: pass B — floor(H/2) white PERCENT-10 rows at 2px pitch,
 *    first row (MainFrame word % 3 != 0) ? 1 : 0.
 *  - 0x48184..0x4820c: three black PERCENT-0x14 bands at (0,y,W,2),
 *    (0,y+0x37,W,0x10), (0,y+0x65,W,9), y = _iSlowLineY.
 *  - 0x48210..0x48374: three PERCENT-0x64 0x324130 rows at CY +
 *    _iWaveLineY{1,2,3}[_iLineFrm % 10] (tables @0x8d2e8/@0x8d2fc/@0x8d310).
 *  - 0x482d0..0x4830c: covers CMENU[0] (0,0,anchor 9), CMENU[1] (W,H,0x24).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import {
  ROP2_MENU_GEOMETRY, createRoP2DrawBackState, rop2DrawBackOpen, rop2DrawBackStep,
  rop2DrawBackDraws, describeRoP2MenuDraw, paintRoP2Menu, ROP2_DRAW_BACK,
} from '../src/render/rop2/menu.js';
import { rop2HostBackdropDraws, paintRoP2HostBackdrop } from '../src/ui/rop2/host/backdrop.js';
import { describeRoP2MenuFrameBackDraw, describeRoP2MainMenuDraw, ROP2_TITLE_MOTIONS } from '../src/render/rop2/title.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { rop2Css565 } from '../src/render/rop2/prim565.js';

const g = ROP2_MENU_GEOMETRY;

test('geometry: the three new layers carry the native literals (pitch 2 / 200 rows; bands 2,16,9 at +0,+55,+101 PERCENT 20; wave 0x324130 PERCENT 100 at CY + tables)', () => {
  assert.deepEqual({ ...g.scanlines2 }, { x: 0, y: 0, w: 240, h: 1, step: 2, count: 200, rgb: '#ffffff', alphaPct: 10 });
  assert.equal(g.sweep.alphaPct, 0x14);
  assert.equal(g.sweep.rgb, '#000000');
  assert.deepEqual(g.sweep.bands.map((b) => [b.dy, b.h]), [[0, 2], [0x37, 0x10], [0x65, 9]]);
  assert.deepEqual({ initY: g.sweep.initY, openY: g.sweep.openY, resetBelow: g.sweep.resetBelow, step: g.sweep.step }, { initY: 0, openY: 400, resetBelow: -0x6d, step: -1 });
  assert.deepEqual({ rgb: g.waveLines.rgb, alphaPct: g.waveLines.alphaPct, cy: g.waveLines.cy, period: g.waveLines.period, wrapAt: g.waveLines.wrapAt },
    { rgb: '#324130', alphaPct: 100, cy: 200, period: 10, wrapAt: 0x62 });
  // s16 tables decoded from the binary (bc ff bb ff ... / bf ff 55 00 ... / 37 00 57 00 ...)
  assert.deepEqual(g.waveLines.tables.map((t) => [...t]), [
    [-68, -69, -67, -70, -89, -91, -89, -27, -31, -29],
    [-65, 85, -65, -68, 85, 83, 85, -25, -29, -27],
    [55, 87, 55, 52, 87, 85, 87, -17, -21, -19],
  ]);
});

test('state: extern_init zeros; OnMsgOpen seeds the sweep to H; a step moves the sweep by -1 every frame and wraps below -109 to H; _iLineFrm steps on even frames only and wraps 99 -> 0', () => {
  const s = createRoP2DrawBackState();
  assert.deepEqual(s, { sweepY: 0, lineFrm: 0, frame: 0 });
  rop2DrawBackStep(s);
  assert.deepEqual(s, { sweepY: -1, lineFrm: 0, frame: 1 }, 'frame 1 (odd word): sweep -1, lineFrm untouched');
  rop2DrawBackStep(s);
  assert.deepEqual(s, { sweepY: -2, lineFrm: 1, frame: 2 }, 'frame 2 (even word): lineFrm +1');
  // 0 -> -109 is 109 steps; the step that SEES -110 resets to H.
  const w = createRoP2DrawBackState();
  for (let i = 0; i < 110; i += 1) rop2DrawBackStep(w);
  assert.equal(w.sweepY, -110);
  rop2DrawBackStep(w);
  assert.equal(w.sweepY, 400, 'cmn #0x6d0000 / bge: -110 < -109 -> _lcdG.H');
  rop2DrawBackStep(w);
  assert.equal(w.sweepY, 399);
  // the full cycle from H back to H is 510 frames (399 .. -110 then reset)
  const c = rop2DrawBackOpen(createRoP2DrawBackState());
  assert.equal(c.sweepY, 400);
  let n = 0;
  do { rop2DrawBackStep(c); n += 1; } while (c.sweepY !== 400);
  assert.equal(n, 511, '400 -> -110 (510 steps) + the reset step');
  // lineFrm: 0..99 then 0 (cmp #0x62; addle +1; else store 0)
  const l = createRoP2DrawBackState();
  for (let i = 0; i < 2 * 99; i += 1) rop2DrawBackStep(l);
  assert.equal(l.lineFrm, 99);
  rop2DrawBackStep(l); rop2DrawBackStep(l);
  assert.equal(l.lineFrm, 0, '99 wraps to 0 on the next even frame');
  // the shared open helper only touches the sweep
  const o = { sweepY: -50, lineFrm: 7, frame: 13 };
  rop2DrawBackOpen(o);
  assert.deepEqual(o, { sweepY: 400, lineFrm: 7, frame: 13 });
});

test('draws: native op order and per-frame values (pass B phase by frame % 3, bands ride sweepY, wave ys = CY + table[lineFrm % 10])', () => {
  const s0 = createRoP2DrawBackState();
  const d0 = rop2DrawBackDraws(s0);
  assert.deepEqual(d0.map((d) => d.kind), ['backdrop-blend', 'backdrop-scanlines', 'backdrop-scanlines2', 'backdrop-sweep', 'backdrop-wave', 'cover', 'cover']);
  assert.equal(d0[2].offset, 0, 'frame 0: 0 % 3 == 0 -> pass B starts at row 0');
  assert.equal(d0[3].y, 0);
  assert.deepEqual(d0[4].ys, [200 - 68, 200 - 65, 200 + 55]);
  const s1 = rop2DrawBackStep(createRoP2DrawBackState());
  const d1 = rop2DrawBackDraws(s1);
  assert.equal(d1[2].offset, 1, 'frame 1: 1 % 3 != 0 -> row 1');
  assert.equal(d1[3].y, -1);
  const s3 = createRoP2DrawBackState();
  for (let i = 0; i < 3; i += 1) rop2DrawBackStep(s3);
  assert.equal(rop2DrawBackDraws(s3)[2].offset, 0, 'frame 3: 3 % 3 == 0 -> row 0 again');
  // the in-game menu plan and the host composer in-game mode emit the SAME set (0x3b5e41 @0x483dc)
  const plan = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { error: null }, { textBanks: {} }, { back: s1 });
  assert.deepEqual(plan.draws.slice(0, 7), d1);
  assert.deepEqual(rop2HostBackdropDraws(s1, true), d1);
  // Title host backdrop (GameMenu_drawBack @0x48034 false -> 0x48378..0x48380) uses 0x555f57 @0x483f8
  const dTitle = rop2HostBackdropDraws(s1);
  assert.equal(dTitle[0].rgb, '#555f57');
  assert.equal(d1[0].rgb, '#3b5e41');
});

function recorder() {
  const seen = [];
  let alpha = 1; let fill = '';
  const ctx = {
    get globalAlpha() { return alpha; }, set globalAlpha(v) { alpha = v; },
    set fillStyle(v) { fill = v; }, get fillStyle() { return fill; },
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, stroke() {}, clip() {}, translate() {}, scale() {}, rotate() {},
    drawImage() { return true; }, measureText: () => ({ width: 0 }),
    fillRect(x, y, w, h) { seen.push([x, y, w, h, fill, alpha]); },
  };
  return { ctx, seen };
}

test('paint: the layers rasterize as the native DM_FillRectAlphaRGB calls (200 pass-B rows, three 20 % black bands, three 100 % 0x324130 rows) and the audit names them', () => {
  const s = createRoP2DrawBackState();
  for (let i = 0; i < 25; i += 1) rop2DrawBackStep(s); // sweepY -25, frame 25 (25 % 3 = 1 -> offset 1), lineFrm 12 -> k 2
  const { ctx, seen } = recorder();
  const audit = paintRoP2Menu(ctx, { kind: 'rop2-host-backdrop', draws: rop2DrawBackDraws(s) }, { banks: { CMENU: [] }, sprites: {}, spriteImages: {} });
  const white = seen.filter((c) => c[4] === '#ffffff');
  assert.equal(white.length, 133 + 200);
  assert.ok(white.slice(133).every((c, i) => c[1] === 1 + 2 * i && c[3] === 1 && c[5] === 0.1), 'pass B rows 1,3,...,399 at 10 %');
  const black = seen.filter((c) => c[4] === '#000000');
  assert.deepEqual(black.map((c) => [c[1], c[3], c[5]]), [[-25, 2, 0.2], [-25 + 55, 16, 0.2], [-25 + 101, 9, 0.2]]);
  // the fill pen is the packed 565 word (MC_grpGetPixelFromRGB), so the wave
  // rows paint 0x324130's quantised ink (tests/rop2-parity-primitives.test.js)
  const wave = seen.filter((c) => c[4] === rop2Css565('#324130'));
  assert.deepEqual(wave.map((c) => [c[1], c[3], c[5]]), [[200 - 67, 1, 1], [200 - 65, 1, 1], [200 + 55, 1, 1]], 'k = 12 % 10 = 2');
  assert.deepEqual(audit.scanlines2, { count: 200, step: 2, offset: 1, rgb: '#ffffff', alphaPct: 10 });
  assert.deepEqual(audit.sweep, { y: -25, bands: [[-25, 2], [30, 16], [76, 9]], alphaPct: 20 });
  assert.deepEqual(audit.wave, { lineFrm: 12, ys: [133, 135, 255], rgb: '#324130' });
  const host = paintRoP2HostBackdrop(recorder().ctx, { banks: { CMENU: [] } }, s);
  assert.equal(host.sweepY, -25); assert.equal(host.lineFrm, 12);
});

test('MenuFrame_drawBack alone = the black clear + the s/SPR_TITLE action-3 backdrop; the main-menu plan starts with exactly those two ops', () => {
  const back = describeRoP2MenuFrameBackDraw();
  assert.deepEqual(back.draws, [
    { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: ROP2_TITLE_MOTIONS.staticBackdrop, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 },
  ]);
  const menu = describeRoP2MainMenuDraw({ backdropCell: 0, rowMots: [0, 0, 0, 0, 0, 0], rowCells: [0, 0, 0, 0, 0, 0] });
  assert.deepEqual(menu.draws.slice(0, 2), back.draws);
  assert.equal(menu.draws.length, 8, 'clear + backdrop + six rows');
  const wide = describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, { lcdW: 576, lcdH: 960 });
  assert.deepEqual([wide.draws[0].w, wide.draws[0].h, wide.draws[1].x, wide.draws[1].y], [576, 960, 288, 480], 'live lcd words thread through like the menu plan');
});

test('S06-06: GameMenu_drawBack @0x47fd4 animation is driven by continuous MainFrame counter', () => {
  // Opening drawn on global frame 2 with lineFrm=0:
  const state = createRoP2DrawBackState();
  rop2DrawBackStep(state, 400, 2);
  assert.equal(state.frame, 2);
  assert.equal(state.lineFrm, 1, 'even global frame (2 & 1 == 0) advances _iLineFrm from 0 to 1');
  const draws2 = rop2DrawBackDraws(state);
  assert.deepEqual(draws2[4].ys, [131, 285, 287], 'wave Ys at lineFrm 1: [131, 285, 287]');
  assert.equal(draws2[2].offset, 1, 'frame 2: 2 % 3 != 0 -> scanlines2 offset 1');

  // Next frame: global frame 3:
  rop2DrawBackStep(state, 400, 3);
  assert.equal(state.frame, 3);
  assert.equal(state.lineFrm, 1, 'odd global frame (3 & 1 != 0) leaves _iLineFrm at 1');
  const draws3 = rop2DrawBackDraws(state);
  assert.equal(draws3[2].offset, 0, 'frame 3: 3 % 3 == 0 -> scanline 2 pass starts at Y=0');

  // Re-opening menu reseeds sweep without resetting _iLineFrm or MainFrame counter:
  rop2DrawBackOpen(state, 400);
  assert.equal(state.sweepY, 400, 'GameMenu_OnMsgOpen @0x49ff4 reseeds sweep to H');
  assert.equal(state.lineFrm, 1, '_iLineFrm persists across menu reopen');

  // MainFrame_Process @0x5bfa4-0x5bfc8 wraps counter > 1000 -> 0:
  const wrapState = createRoP2DrawBackState();
  wrapState.frame = 1001;
  rop2DrawBackStep(wrapState);
  assert.equal(wrapState.frame, 0, 'frame counter wraps past 1000 to 0');
});

test('S06-06: title Options owner advances continuous MainFrame counter across rop2GameSlice calls', () => {
  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
  let sliceNode = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop2GameSlice') sliceNode = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  assert.ok(sliceNode, 'rop2GameSlice found in app.js');
  const sliceCode = appSrc.slice(sliceNode.start, sliceNode.end);

  const rawSandbox = {
    Number,
    Math,
    Date,
    getRoP2FrameSliceMs: () => 50,
    rop2PollRoomTimerAfterInput: () => false,
    rop2QmClosedTapFrameHead() {},
    rop2EventTouchFrameHead() {},
    rop2VmFn: (fn) => rawSandbox.rop2.session[fn],
    rop2: {
      session: {
        snapshot: () => ({ wait: null, queue: [] }),
        gameFrameCount: 0,
        stepMainFrame() { this.gameFrameCount = this.gameFrameCount > 1000 ? 0 : (this.gameFrameCount + 1) | 0; },
      },
    },
    rop2GameStarted: false,
    rop2OptOverlay: { sel: 0 },
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2WorldSaveAdvance() {},
    rop2CollectionSaveAdvance() {},
    rop2Mini: null,
    ROP2_DRAW_BACK,
    rop2DrawBackStep,
    rop2Host: {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { tick() {}, stepFrame() {} },
      credits: { tick() {}, stepFrame() {} },
      audio: { handle() {} },
    },
    rop2CollectionHub: { tick() {} },
    rop2EventReturnFrame: false,
    drainRoP2Audio() {},
    syncRoP2SurfaceTransitions() {},
    rop2FinishWorldDispatchJournal() {},
    rop2MenuAnimPending: false,
    canvas: { dataset: {} },
  };

  const proxySandbox = new Proxy(rawSandbox, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => {};
    },
  });

  const context = vm.createContext(proxySandbox);
  ROP2_DRAW_BACK.frame = 0;
  ROP2_DRAW_BACK.lineFrm = 0;
  ROP2_DRAW_BACK.sweepY = 0;
  vm.runInContext(sliceCode, context);

  const history = [];
  for (let i = 0; i < 4; i += 1) {
    vm.runInContext('rop2GameSlice();', context);
    history.push({
      frame: ROP2_DRAW_BACK.frame,
      lineFrm: ROP2_DRAW_BACK.lineFrm,
      scanOffset: rop2DrawBackDraws(ROP2_DRAW_BACK)[2].offset,
    });
  }

  // Native MainFrame_Process @0x5bf9c advances mainFrame[0] on each slice.
  // GameMenu_drawBack @0x48384 steps lineFrm on even frames only.
  // GameMenu_drawBack @0x48104 computes scanlines2 offset modulo 3.
  assert.deepEqual(history.map((h) => h.frame), [1, 2, 3, 4], 'MainFrame counter advances 1..4 across 4 slices');
  assert.deepEqual(history.map((h) => h.lineFrm), [0, 1, 1, 2], 'lineFrm steps on even frames only (0, 1, 1, 2)');
  assert.deepEqual(history.map((h) => h.scanOffset), [1, 1, 0, 1], 'scanlines2 offset alternates (1, 1, 0, 1)');
});
test('S12-18: Notebook background flicker uses continuous MainFrame counter (GameMenu_drawBack @0x47fd4, 0x4801c, 0x48104)', () => {
  const state = createRoP2DrawBackState();
  // Global frame 120 (even): lineFrm becomes 1, scanlines2 offset becomes 0 (120 % 3 === 0)
  rop2DrawBackStep(state, 400, 120);
  assert.equal(state.frame, 120);
  assert.equal(state.lineFrm, 1, 'frame 120 is even: lineFrm advances to 1');
  const draws = rop2DrawBackDraws(state, 120);
  assert.equal(draws[2].offset, 0, 'frame 120: 120 % 3 == 0 -> scanlines2 offset 0');
});

test('S07-11: Title adapter submenus step ROP2_DRAW_BACK with continuous MainFrame counter (GameMenu_drawBack @0x47fd4)', () => {
  const adapter = createRoP2TitleAdapter({ gameTickMs: 50 });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  adapter.tick(50); // Frame 1: LoadFrame(5) -> MenuFrame_OnMsgOpen + 1st MenuFrame_Render
  assert.equal(adapter.status().phase, 'menu');
  // Tick 2 more frames in main menu (3 main-menu frames total):
  adapter.tick(50);
  adapter.tick(50);
  // Open start menu:
  assert.equal(adapter.handleKey('OK'), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50); // Frame 4
  assert.equal(ROP2_DRAW_BACK.frame, 4, 'ROP2_DRAW_BACK.frame inherits continuous MainFrame counter 4');
  const draws = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws[2].offset, 1, 'frame 4: 4 % 3 !== 0 -> scanlines2 offset 1');
  adapter.tick(50); // Frame 5
  assert.equal(ROP2_DRAW_BACK.frame, 5);
  adapter.tick(50); // Frame 6
  assert.equal(ROP2_DRAW_BACK.frame, 6);
  const draws6 = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws6[2].offset, 0, 'frame 6: 6 % 3 === 0 -> scanlines2 offset 0');
});

test('S07-11: Collection hub preserves continuous MainFrame counter and dwell phase without resetting to 1', async () => {
  const { createRoP2CollectionHubAdapter } = await import('../src/ui/rop2/host/collection-hub.js');
  const { makeFrameClock } = await import('../src/ui/rop2/host/contract.js');
  const { loadRoP2Content } = await import('../src/resources/rop2/catalogs2.js');
  const fs = await import('node:fs');
  const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

  // Set ROP2_DRAW_BACK to frame 10 (simulating title dwell of 10 frames):
  ROP2_DRAW_BACK.frame = 10;
  assert.equal(ROP2_DRAW_BACK.frame, 10);

  // Mount collection hub without shared frameClock: incremental stepping preserves frame 11:
  const hub = createRoP2CollectionHubAdapter({ gameTickMs: 50, content: () => content });
  assert.equal(hub.mount(), true);
  hub.tick(50);

  assert.equal(ROP2_DRAW_BACK.frame, 11, 'first hub frame must advance to 11, NOT reset to 1');
  const draws11 = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws11[2].offset, 1, 'frame 11: 11 % 3 !== 0 -> offset 1');

  hub.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 12, 'second hub frame advances to 12');
  const draws12 = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws12[2].offset, 0, 'frame 12: 12 % 3 === 0 -> offset 0');

  // Test with shared frameClock (as wired in app.js):
  const sharedClock = makeFrameClock({ gameTickMs: 50 });
  sharedClock.frames = 10; // title dwell reached 10

  const hubWithClock = createRoP2CollectionHubAdapter({ gameTickMs: 50, content: () => content, frameClock: sharedClock });
  assert.equal(hubWithClock.mount(), true);
  hubWithClock.tick(50);

  assert.equal(ROP2_DRAW_BACK.frame, 11, 'shared frameClock advances to 11');
  assert.equal(sharedClock.frames, 11);

  // S11-08: the adapter-private clock is unbounded; MainFrame_Process's
  // 1002-frame wrap lives in the VM counter (vm-rop2 advanceGameFrame @0x5bf9c)
  // and reaches the hub through ctx.globalFrame/session.gameFrameCount.
  sharedClock.frames = 1001;
  hubWithClock.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 1002, 'generic clock keeps counting past 1001');
  assert.equal(sharedClock.frames, 1002);
});
