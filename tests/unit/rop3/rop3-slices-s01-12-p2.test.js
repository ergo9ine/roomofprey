// Consolidated unit suite (20 source files): tests/unit/rop3/rop3-slices-s01-12-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { advanceRoP3Audio, createRoP3AudioAdapter, initialRoP3AudioState } from '../../../src/packs/rop3/core/audio-policy.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop } from '../../../src/packs/rop3/core/saves.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { cashMainCheckTouchByAct, createCashMain, openCashMain } from '../../../src/packs/rop3/render/frontmenu.js';
import { commitRoP3TitleBannerCell, createRoP3TitleBannerCellState, describeHudBandDraw, describeHudTitleBannerDraw, paintRoP3HudBand, paintRoP3HudTitleBanner, ROP3_HUD_BANNER, rop3TitleBannerDrawCell } from '../../../src/packs/rop3/render/hud.js';
import { paintRoP3HfPage } from '../../../src/packs/rop3/render/mainmenu.js';
import { createPaperMachine, gameMenuActOutcome } from '../../../src/packs/rop3/render/menu.js';
import * as GM from '../../../src/packs/rop3/render/menu.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../../../src/packs/rop3/render/missionpop.js';
import * as NB from '../../../src/packs/rop3/render/notebook.js';
import { rop3Css565, rop3Expand565 } from '../../../src/packs/rop3/render/prim565.js';
import { rop3QmKey, rop3QmSetState, rop3QmTap } from '../../../src/packs/rop3/render/quickmenu.js';
import { planRoomSprites3 } from '../../../src/packs/rop3/render/room.js';
import { drawSpriteCell3 } from '../../../src/packs/rop3/render/sprite.js';
import { drawRoP3Page, layoutRoP3Text } from '../../../src/packs/rop3/render/text.js';
import { paintRoP3TimerHud, planRoP3TimerHud, ROP3_TIMER_HUD, rop3ClockDigits, rop3ClockStripRead } from '../../../src/packs/rop3/render/timerhud.js';
import { paintRoP3TitlePlan } from '../../../src/packs/rop3/render/title.js';
import { loadShellTexts } from '../../../src/packs/rop3/resources/texts.js';
import { decodeTouchLayout, loadTouchLayouts } from '../../../src/packs/rop3/resources/touch-layout.js';
import { createRoP3FrontAdapter, createRoP3TitleAdapter } from '../../../src/packs/rop3/ui/index.js';
import { createYesNo, keyYesNo, yesNoSideFromTap } from '../../../src/packs/rop3/ui/popup.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { bankChildren, makeCanvas, manifest, readJson, ROOT as __imp_1_ROOT, spriteRecord } from '../../helpers/rop3-s06-assets.js';
import { createLivePump } from '../../helpers/rop3-s06-live-pump.js';
import { parse as __imp_0_parse } from 'acorn';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop3-s06-bag-gamemenu-opening-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-bag-gamemenu-opening-render", async () => {
/**
 * Surface S06-02: The bag and GameMenu miss their opening render; the bag also skips frame zero
 * Native rules:
 * - QuickMenu_initFrame @0x87e64 calls MainFrame_InitFrame @0x6e4c8 resetting frame word to 0.
 * - GameFrame_Process @0x51e64 KeyProc opens menu.
 * - MainFrame_Render @0x6e654 calls newly installed QuickMenu_Render @0x89b6c without second Process.
 * - QuickMenu_Render reads frame 0..2: Y = 5*frame - 103. First render is Y = -103 (frame 0).
 * - GameMenu_OnMsgOpen @0x59108 sets UI 1 and installs its Render; MainFrame_Render invokes it immediately.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/index.js'), 'utf8');

test('S06-02: rop3QmCapture triggers opening QuickMenuSlice with frame 0 upon snapshot resolution', () => {
  // rop3QmCapture must trigger rop3QuickMenuSlice on firstPaint
  assert.match(
    appSrc,
    /function rop3QmCapture\(\) \{\s*const leaf = rop3Shell\.leaf;\s*rop3\.captureQuickMenuSnapshot\(\)\s*\.then\(\(snap\) => \{\s*if \(rop3Shell\.leaf === leaf && leaf\) \{\s*leaf\.qmSnapshot = snap;\s*if \(leaf\.qm\?\.firstPaint\) \{\s*rop3QuickMenuSlice\(0\);/,
    'rop3QmCapture must trigger opening rop3QuickMenuSlice(0) when snapshot resolves with firstPaint true'
  );
  // rop3QuickMenuSlice must preserve frame 0 on firstPaint without advancing mainFrameProcess
  assert.match(
    appSrc,
    /if \(q\.firstPaint\) \{\s*q\.firstPaint = false;\s*q\.frame = 0;\s*\} else \{\s*q\.frame = rop3\.session\.mainFrameProcess\(\);\s*\}/,
    'rop3QuickMenuSlice must draw frame 0 on firstPaint and only advance mainFrameProcess on subsequent frames'
  );
});

test('S06-02: rop3OpenGameMenu triggers opening rop3GameMenuSlice upon snapshot resolution', () => {
  const currentAppSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/index.js'), 'utf8');
  assert.match(
    currentAppSrc,
    /capture = rop3\.captureGameMenuSnapshot\(\{ elapsedMs: menuPend \}\);[\s\S]*?Promise\.resolve\(capture\)\s*\.then\(\(snap\) => \{\s*menuRef\.snapshot = snap;\s*if \(rop3Shell\.menu === menuRef && menuRef\.firstPaint && typeof rop3GameMenuSlice === 'function'\) \{\s*rop3GameMenuSlice\(\);/,
    'rop3OpenGameMenu must trigger opening rop3GameMenuSlice() when snapshot resolves'
  );
});

test('S06-02: rop3QuickMenuSlice first paint executes frame 0 (Y=-103), second paint advances to frame 1', async () => {
  const { RoP3GameSession } = await import("../../../src/packs/rop3/core/vm.js");
  const { ROP3_PACK } = await import("../../../src/game/registry.js");
  const vm = await import('node:vm');
  const { createRequire } = await import('node:module');
  const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

  let fnSource = '';
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3QuickMenuSlice') {
      fnSource = appSrc.slice(...node.range);
    }
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) val.forEach(walk);
      else if (val?.type) walk(val);
    }
  })(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

  const s = new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.resetMainFrameCount();

  const q = { frame: 0, firstPaint: true };
  const leaf = { kind: 'item', qm: q, qmSnapshot: {} };
  const dataset = {};
  const painted = [];
  const ctx = {
    rop3Shell: { leaf },
    rop3QmBusy: false,
    rop3: {
      session: s,
      paintQuickMenu: async (args) => {
        painted.push(args.q.frame);
        return { audit: null, calls: [] };
      },
    },
    canvas: { dataset },
    rop3Content: null,
  };

  vm.runInContext(`${fnSource}\nglobalThis.slice = rop3QuickMenuSlice;`, vm.createContext(ctx));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  // First paint: opening render at frame 0
  ctx.slice(0);
  await settle();
  assert.equal(painted[0], 0, 'first painted frame must be 0 (Y=-103)');
  assert.equal(dataset.rop3QmFrame, '0', 'dataset.rop3QmFrame must be 0 on opening render');

  // Second paint: scheduled render at frame 1
  ctx.slice(50);
  await settle();
  assert.equal(painted[1], 1, 'second painted frame must advance to 1 (Y=-98)');
  assert.equal(dataset.rop3QmFrame, '1', 'dataset.rop3QmFrame must be 1 on second render');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-banner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-banner", async () => {
// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S06 — the in-room op62 room-title banner (`GameFrame_drawTitle @0x4f978`,
 *  `GameFrame_loadTitleImg @0x4fbe0`). The APK loads a SEPARATE
 *  `s/SPR_TITLESPR` + `i/MGR_TITLESPR` bank (9 children, 16 actions) and an
 *  `i/IMG_TITLEBACK` card; the port used the title-screen `i/MGR_TITLE`
 *  container child = state byte and never loaded a bank the painter could
 *  resolve. These tests run the production `describeHudTitleBannerDraw` /
 *  `paintRoP3HudTitleBanner` with the staged VFS art.
 */


const css565Word = (word) => {
  const [r, g, b] = rop3Expand565(word);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
};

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-gamemenu-shared-mainframe.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-gamemenu-shared-mainframe", async () => {
/**
 * Surface S06-05: GameMenu freezes the shared frame word and shifts the returning choice fade
 * Native rules:
 * - MainFrame_Process @0x6e4d8: 0x6e4dc calls MainFrame_Get; 0x6e4e0..0x6e504 increments
 *   the ONE counter (old > 1000 -> 0) before dispatching nBASE_Process.
 *   GameMenu_Process @0x520b0 is inert but does not bypass that increment.
 * - EventMgr_drawSelect @0x491e0: 0x493f8..0x49404 reads MainFrame_Get()[0] and tests bit 0.
 *   Only an even frame increments close phase 1..7 at 0x49408..0x4941c.
 * - With count 123 on menu entry, 15 menu callbacks leave 138.
 *   On return to a confirmed choice, counts 139/140/141/142 draw close phases 1/1/2/2.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/index.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

let gameMenuSliceSource = '';
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameMenuSlice') {
    gameMenuSliceSource = appSrc.slice(...node.range);
  }
  for (const val of Object.values(node)) {
    if (Array.isArray(val)) val.forEach(walk);
    else if (val?.type) walk(val);
  }
})(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function freshSession() {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S06-05: 15 GameMenu frames advance session._mainFrameCount from 123 to 138 via rop3GameMenuSlice', async () => {
  const s = freshSession();
  s._mainFrameCount = 123;

  const dataset = {};
  const menu = {
    snapshot: {},
    outOfGame: false,
    firstPaint: false,
    ui: { changeGmUiFrm: () => [] },
    paper: { paperMot: 0 },
  };
  const ctx = {
    rop3Shell: { menu, leaf: null },
    rop3GameMenuBusy: false,
    rop3: {
      session: s,
      paintGameMenuFrame: async () => ({ paperMot: 0 }),
    },
    canvas: { dataset },
    rop3SelectPopupLive: () => null,
  };

  vm.runInContext(`${gameMenuSliceSource}\nglobalThis.slice = rop3GameMenuSlice;`, vm.createContext(ctx));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  for (let i = 0; i < 15; i++) {
    ctx.slice();
    await settle();
  }

  assert.equal(s._mainFrameCount, 138, '15 GameMenu frames must advance session._mainFrameCount from 123 to 138');
});

test('S06-05: rop3GameMenuSlice in app.js advances session.mainFrameProcess on scheduled menu frames', () => {
  const currentAppSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/index.js'), 'utf8');
  assert.match(
    currentAppSrc,
    /function rop3GameMenuSlice\(\) \{\s*const menu = rop3Shell\.menu;\s*if \(!menu \|\| rop3GameMenuBusy \|\| \(!menu\.snapshot && !menu\.outOfGame\)\) return;\s*if \(!menu\.outOfGame\) \{\s*if \(menu\.firstPaint\) \{\s*menu\.firstPaint = false;\s*\} else \{\s*rop3\.session\?\.mainFrameProcess\?\.\(\);\s*\}\s*\}/,
    'rop3GameMenuSlice must consume firstPaint on opening paint and call session.mainFrameProcess() on scheduled frames'
  );
});

test('S06-05: boot.js stepMainFrame steps boot-local counter and does not delegate to session.mainFrameProcess', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/core/boot.js'), 'utf8');
  assert.match(
    bootSrc,
    /const stepMainFrame = \(\) => \{\s*mainFrameNo = mainFrameNo > 1000 \? 0 : mainFrameNo \+ 1;\s*return mainFrameNo;\s*\};/,
    'stepMainFrame must advance boot-local mainFrameNo without delegating to session.mainFrameProcess'
  );
});

test('S06-05: live pump frames via actual rop3Pump + rop3GameSlice + boot stepMainFrame advance the shared word by +1', async () => {
  // Production path for every case below: the real rop3Pump dispatches the
  // frame, the real rop3GameSlice runs its entry rop3.stepMainFrame (the
  // production boot counter, MainFrame_Process @0x6e4d8) and the room tick,
  // and the real menu slices (rop3GameMenuSlice / rop3QuickMenuSlice /
  // rop3NotebookSlice) own their frames. Room paint, audio, saves and
  // catalog strings are stubbed; every count and firstPaint transition runs
  // production code.
  function settledMenu() {
    return { snapshot: {}, outOfGame: false, firstPaint: false, paper: { paperMot: -1 }, ui: {} };
  }

  // 1. Room-idle pump frame: gameSlice entry + session.tick.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'room-idle pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.draws, [{ cursor: 1, count: 101 }], 'room-idle pump frame draws the room once at count 101');
  }

  // 2. Settled bag pump frame: gameSlice entry + rop3QuickMenuSlice.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    live.ctx.rop3Shell.leaf = { kind: 'item', qm: { firstPaint: false, frame: 100 }, qmSnapshot: {} };
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'settled bag pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.paints, [{ type: 'bag', count: 101 }], 'settled bag pump frame paints once at count 101');
  }

  // 3. Settled notebook pump frame: gameSlice entry + rop3NotebookSlice.
  // The production notebook painter runs the leaf describer, so the leaf
  // uses the real mission open state and paper machine (settled at 17).
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    const nb = NB.nbMissionOpen({ getSwitch: () => 0, inGame: true });
    const paper = GM.createPaperMachine({ skipAnim: () => true });
    paper.changePaperState(nb.paperOpen);
    live.ctx.rop3Shell.leaf = { kind: 'mission', nb, paper, firstPaint: false };
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'settled notebook pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.paints, [{ type: 'notebook', count: 101 }], 'settled notebook pump frame paints once at count 101');
  }

  // 4. Settled GameMenu pump frame: gameSlice entry + rop3GameMenuSlice.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    live.ctx.rop3Shell.menu = settledMenu();
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'settled GameMenu pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.equal(live.ctx.rop3Shell.menu.firstPaint, false, 'settled GameMenu slice leaves firstPaint consumed');
  }

  // 5. Counter wrap at the GameMenu slice: 1000 -> 1001 -> 0 (MainFrame_Process @0x6e4d8: old > 1000 -> 0).
  {
    const live = createLivePump();
    live.session._mainFrameCount = 1000;
    live.ctx.rop3Shell.menu = settledMenu();
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 1001, 'GameMenu pump frame advances 1000 -> 1001');
  }
  {
    const live = createLivePump();
    live.session._mainFrameCount = 1001;
    live.ctx.rop3Shell.menu = settledMenu();
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 0, 'GameMenu pump frame wraps 1001 -> 0');
  }

  // 6. Fifteen settled GameMenu pump frames: 123 -> 138.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 123;
    live.ctx.rop3Shell.menu = settledMenu();
    for (let i = 0; i < 15; i += 1) {
      await live.pump(1000 + 50 * i);
    }
    assert.equal(live.session._mainFrameCount, 138, '15 settled GameMenu pump frames advance 123 -> 138');
    assert.equal(live.bootCount(), 15, 'every pump ran the gameSlice entry stepMainFrame');
  }

  // 7. Opening GameMenu pump frame: the room tick opens the menu through the
  // production rop3OpenGameMenu, and the opening slice consumes firstPaint
  // without a second increment.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    live.session.world3Hooks = {
      keyArm: (k) => { if (k === -16) live.ctx.rop3OpenGameMenu(); },
      isMenuOpen: () => !!live.ctx.rop3Shell.menu,
    };
    live.session.world3KeyDown(-16);
    await live.pump(1000);
    assert.equal(live.ctx.rop3Shell.menu.firstPaint, false, 'opening GameMenu slice consumes firstPaint');
    assert.equal(live.session._mainFrameCount, 101, 'opening GameMenu pump frame counts exactly once (no double increment)');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-host-source.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-host-source", async () => {
      const parse = __imp_0_parse;
/** S06 host wiring pins for the two paths whose trigger state (a live
 *  mission queue / an EventMgr result popup over the bag) cannot be reached
 *  from the first room with a short deterministic input script. The real
 *  production slice functions are extracted from src/app.js and run in
 *  a vm sandbox, the repository's host-seam pattern (e.g. ending-clock-seam). */


const root = fileURLToPath(new URL('../', __TESTS_URL));
const src = fs.readFileSync(path.join(root, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

function fnSource(name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const matches = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) matches.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.equal(matches.length, 1, `exactly one ${name}`);
  return src.slice(matches[0].start, matches[0].end);
}

/** Find function declarations at ANY depth (the host helpers live inside
 *  startRoP3, so a top-level walk would miss them). */
function hostFunctions(names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', ranges: true });
  const found = new Map();
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
      assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
      found.set(node.id.name, src.slice(...node.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }(ast));
  return found;
}

/** Find a named method property at ANY depth (the host's input seams are
 *  object-literal methods inside startRoP3). */
function hostMethod(name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', ranges: true });
  let hit = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'Property' && node.method && node.key?.name === name) {
      assert.equal(hit, null, `duplicate ${name}`);
      hit = `function ${src.slice(...node.range)}`;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }(ast));
  assert.ok(hit, `missing production method ${name}`);
  return hit;
}

async function macrotask() { await new Promise((done) => setTimeout(done, 0)); }

test('S06-03c: an idle HUD shortcut keydown only latches; the frame process runs the arm', () => {
  // GameFrame_KeyPressed @0x50554 stores the key in _world3Key and returns;
  // GameFrame_Process @0x51ed4 calls GameFrame_KeyProc @0x50ed8 on the next
  // process, which executes the HUD shortcut. The host must not run KeyProc
  // inside the DOM keydown.
  const hudKey = hostMethod('hudKey');
  const seen = { down: 0, proc: 0, arm: 0 };
  const ctx = {
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: {
      session: {
        wait: null, funcQueue: [], _world3PendingTouch: 0, _world3Key: null,
        world3KeyDown(k) { seen.down += 1; this._world3Key = k; return true; },
        _world3KeyProc() { seen.proc += 1; },
      },
    },
    performance: { now: () => 1000 },
    rop3RoomKeyGateOpen: () => true,
    rop3Session: { hudKeyArm() { seen.arm += 1; } },
  };
  vm.runInContext(`${hudKey}\nglobalThis.__hudKey = hudKey;`, vm.createContext(ctx), { timeout: 10000 });
  ctx.__hudKey(0x33);
  assert.equal(seen.down, 1, 'keydown latches through world3KeyDown');
  assert.equal(seen.proc, 0, 'no KeyProc inside the keydown: GameFrame_Process @0x51ed4 runs it');
  assert.equal(seen.arm, 0, 'the idle shortcut arm waits for the frame process');
  assert.equal(ctx.canvas.dataset.rop3MenuKey, 'hud:pending:0x33', 'the keydown publishes only the latch');
});

test('S06-05: MainFrame_Render order — the toast composites AFTER the active element render resolves', async () => {
  const order = [];
  const canvas = makeCanvas(240, 400);
  const baseDraw = canvas.drawImage.bind(canvas);
  canvas.drawImage = (img, ...args) => { order.push(img?.tag ?? 'untagged'); baseDraw(img, ...args); };
  const cm = { tag: 'mission-pop', width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) };
  // MissionData_drawBase's Gbm child is 0x10; the bank is manifest order.
  const cmBank = Array.from({ length: 0x11 }, (_, i) => (i === 0x10 ? cm : null));
  const bag = { tag: 'bag-render', width: 1, height: 1, px: new Uint8ClampedArray(4) };
  let releaseActive = null;
  const activeTail = new Promise((resolve) => { releaseActive = resolve; })
    .then(() => { canvas.drawImage(bag, 0, 0); });
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: {}, leaf: null },
    rop3ActivePaintTail: activeTail,
    rop3: { session: { snapshot: () => ({ wait: null }) } },
    renderer: { ctx: canvas },
    rop3HostArt: { banks: { 'i/MGR_CM': cmBank }, font: null },
    describeRoP3MissionPopDraw,
    paintRoP3MissionPop,
    rop3ShellCatalog: () => '제목',
    getMissionTitle: 1,
    rop3ShellText: () => '달성',
  });
  vm.runInContext(`let rop3MissionPopBusy = false;\nlet rop3MissionPopShown = false;\n${fnSource('rop3MissionPopPaint')}\nglobalThis.run = rop3MissionPopPaint;`, context);
  // MainFrame_Render @0x6e654-@0x6e674: element Render first, then drawPop.
  context.run({ x: 240, y: 8, alpha: 0x32, alpha2: 0x32, id: 1 });
  assert.deepEqual(order, [], 'the toast waits for the in-flight active render');
  releaseActive();
  await macrotask();
  await macrotask();
  assert.deepEqual(order, ['bag-render', 'mission-pop'],
    'the bag render lands first, then the MissionData_drawPop composite');
});

test('S06-05: the active element painter is the production tail (no synchronous toast overwrite)', () => {
  const body = fnSource('rop3MissionPopPaint');
  assert.match(body, /void rop3ActivePaintTail\.then\(/, 'the active-owner arm chains on the last started element paint');
  assert.ok(!/if \(rop3Mini \|\| rop3Shell\.menu \|\| rop3Shell\.leaf\) \{\s*try \{ paintOverActive\(\); \}/.test(body),
    'the toast is never painted synchronously over a pending element render');
});

test('S06-05: paintRoP3MiniFrame composites retained rop3WaitOverlayPop over minigame repaint', () => {
  const order = [];
  const canvas = makeCanvas(240, 400);
  const baseDraw = canvas.drawImage.bind(canvas);
  canvas.drawImage = (img, ...args) => { order.push(img?.tag ?? 'untagged'); baseDraw(img, ...args); };
  const cm = { tag: 'mission-pop', width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) };
  const cmBank = Array.from({ length: 0x11 }, (_, i) => (i === 0x10 ? cm : null));
  const miniImg = { tag: 'minigame-render', width: 1, height: 1, px: new Uint8ClampedArray(4) };
  const popOps = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x32, alpha2: 0x32, id: 1 });
  const context = vm.createContext({
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Mini: {
      state: { family: 'Digi' },
      env: {},
      art: { texts: true, images: [miniImg] },
    },
    rop3WaitOverlayPop: popOps,
    renderer: { ctx: canvas },
    describeChapterClock: () => null,
    describeRoP3MinigameDraw: () => ({ ops: [] }),
    validateRoP3MinigameArt: () => {},
    paintRoP3Minigame: () => { canvas.drawImage(miniImg, 0, 0); return { painted: 1 }; },
    paintRoP3MissionPop,
    rop3HostArt: { banks: { 'i/MGR_CM': cmBank }, font: null },
    rop3ShellCatalog: () => '제목',
    getMissionTitle: 1,
    rop3ShellText: () => '달성',
    rop3: { session: { game: {} } },
  });
  vm.runInContext(`${fnSource('paintRoP3MiniFrame')}\nglobalThis.run = paintRoP3MiniFrame;`, context);
  context.run();
  assert.deepEqual(order, ['minigame-render', 'mission-pop'],
    'MainFrame_Render 0x6e66c-0x6e674: minigame renders first, then retained MissionData_drawPop');
});

test('S06-05: paintRoP3MiniFrame does not throw ReferenceError when extracted into clean harness scope', () => {
  const canvas = makeCanvas(240, 400);
  const context = vm.createContext({
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Mini: {
      state: { family: 'Digi' },
      env: {},
      art: { texts: true, images: [] },
    },
    renderer: { ctx: canvas },
    describeChapterClock: () => null,
    describeRoP3MinigameDraw: () => ({ ops: [] }),
    validateRoP3MinigameArt: () => {},
    paintRoP3Minigame: () => ({ painted: 1 }),
  });
  vm.runInContext(`${fnSource('paintRoP3MiniFrame')}\nglobalThis.run = paintRoP3MiniFrame;`, context);
  context.run();
  assert.equal(context.canvas.dataset.rop3MiniArt, 'painted');
  assert.equal(context.canvas.dataset.rop3MiniError, undefined);
});

test('S06-07: a raw tap on a result notice reaches rop3QmTap with act -1', () => {
  assert.match(src, /const ctx = rop3QmCtx\(q\);\s*\n\s*if \(ctx\.nt\) return rop3QmExec\(rop3QmTap\(q, -1, ctx\), 'tap:notice'\);/,
    'QuickMenu_checkTouchPoint @0x87b48/0x87c04 tests the notice before the act range');
});

test('S06-05b: mission toast animation steps during wait:minigame and wait:popup retain the latest ops', () => {
  // MainFrame_Render @0x6e654 calls the active element's render and then
  // tail-calls MissionData_drawPop @0x349e0 every frame. During a minigame
  // (wait:minigame) or popup (wait:popup), the toast continues animating and
  // re-lays the latest logical frame's ops over the owner surface.
  const names = new Set([
    'rop3MissionPopSlice', 'rop3MissionPopPaint',
    'rop3PaintMissionPopOps', 'rop3MissionPopOverOwner', 'rop3OwnerPaintStart', 'rop3OwnerPaintDone',
  ]);
  const found = hostFunctions(names);
  for (const name of names) {
    assert.ok(found.has(name), `missing production function ${name}`);
  }
  const code = [...found.values()].join('\n');

  for (const waitMode of ['minigame', 'popup']) {
    let currentDraw = null;
    const paints = [];
    const ctx = {
      rop3GameStarted: true,
      rop3MissionPopBusy: false,
      rop3MissionPopShown: false,
      rop3MissionPopOps: null,
      rop3MissionPopOwnerPaints: 0,
      rop3WaitOverlayPop: null,
      rop3Mini: waitMode === 'minigame' ? {} : null,
      rop3Shell: { menu: null, leaf: null },
      canvas: { width: 240, dataset: {} },
      renderer: { ctx: {} },
      rop3HostArt: null,
      rop3ShellCatalog: () => '',
      rop3ShellText: () => '',
      getMissionTitle: () => 0,
      rop3MissionPopDrain: () => {},
      rop3MissionPop: {},
      rop3RenderRoomWithBand: async () => {},
      rop3: {
        session: {
          snapshot: () => ({ wait: waitMode }),
        },
      },
      describeRoP3MissionPopDraw: (d) => (d ? [{ kind: 'toast', step: d.step, x: d.x }] : []),
      stepRoP3MissionPop: () => currentDraw,
      paintRoP3MissionPop: (c, ops) => { paints.push(ops); return { painted: ops.length }; },
    };

    vm.runInContext(code, vm.createContext(ctx), { timeout: 10000 });

    // Step 1
    currentDraw = { step: 1, x: 200 };
    if (waitMode !== 'minigame') ctx.rop3OwnerPaintStart();
    ctx.rop3MissionPopSlice();
    if (waitMode === 'minigame') ctx.rop3MissionPopOverOwner();
    else ctx.rop3OwnerPaintDone();

    // Step 2
    currentDraw = { step: 2, x: 190 };
    if (waitMode !== 'minigame') ctx.rop3OwnerPaintStart();
    ctx.rop3MissionPopSlice();
    if (waitMode === 'minigame') ctx.rop3MissionPopOverOwner();
    else ctx.rop3OwnerPaintDone();

    assert.equal(paints.length, 2, `${waitMode}: both steps must paint over owner`);
    assert.equal(paints[0][0]?.step, 1, `${waitMode}: step 1 painted initial ops`);
    assert.equal(paints[1][0]?.step, 2, `${waitMode}: step 2 painted latest ops`);
  }
});

test('S12-05: collection rewards paint mission achievement toasts outside gameplay (CollMain_Proc @0x8da30, MainFrame_Render @0x6e674)', async () => {
  const names = new Set([
    'rop3MissionPopSlice', 'rop3MissionPopPaint',
    'rop3PaintMissionPopOps', 'rop3MissionPopOverOwner', 'rop3OwnerPaintStart', 'rop3OwnerPaintDone',
  ]);
  const found = hostFunctions(names);
  const code = [...found.values()].join('\n');
  const paints = [];
  let currentDraw = null;
  const ctx = {
    rop3GameStarted: false,
    rop3MissionPopBusy: false,
    rop3MissionPopShown: false,
    rop3MissionPopOps: null,
    rop3MissionPopOwnerPaints: 0,
    rop3WaitOverlayPop: null,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null, collection: { view: 'main' } },
    canvas: { width: 240, dataset: {} },
    renderer: { ctx: {} },
    rop3HostArt: null,
    rop3ShellCatalog: () => '조합의 기본',
    rop3ShellText: () => '달성',
    getMissionTitle: () => 0,
    rop3MissionPopDrain: () => {},
    rop3MissionPop: {},
    rop3ActivePaintTail: Promise.resolve(),
    rop3RenderRoomWithBand: async () => {},
    describeRoP3MissionPopDraw: (d) => (d ? [{ kind: 'toast', step: d.step, x: d.x }] : []),
    stepRoP3MissionPop: () => currentDraw,
    paintRoP3MissionPop: (c, ops) => { paints.push(ops); return { painted: ops.length }; },
  };

  vm.runInContext(code, vm.createContext(ctx), { timeout: 10000 });

  // Simulate mission 16 achievement toast step 1 while on the collection hub (rop3GameStarted = false)
  currentDraw = { step: 1, x: 200, id: 16 };
  ctx.rop3MissionPopSlice();
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(paints.length, 1, 'toast must paint over active collection element even when rop3GameStarted is false');
  assert.equal(paints[0][0]?.step, 1, 'step 1 painted ops');

  // Re-laying over an owner frame completing (e.g. collection re-render)
  ctx.rop3OwnerPaintStart();
  ctx.rop3OwnerPaintDone();
  assert.equal(paints.length, 2, 'toast re-laid over owner after collection paint completes');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-host", async () => {
      const ROOT = __imp_1_ROOT;
      const { bootToRoom } = await import("../../helpers/rop3-s06-host.js?__m=4");
/** S06 host proofs: the real ?game=3 app driven through the committed
 *  DOM/canvas stubs (tests/helpers/rop3-s06-host.js). Each test names the
 *  native owner whose frame/output it observes. */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


let room = null;
test('boot the real pack-3 host into the first room', async () => {
  room = await bootToRoom();
  assert.ok(room, 'host booted');
  assert.ok(Number.isInteger(Number(room.canvas.dataset.rop3Map)), 'in a map');
});

const key = (k) => room.doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
const press = async (k) => {
  key(k);
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
};
async function openMenu() {
  await press('Escape');
  await room.flushFrames(24);
  assert.equal(room.canvas.dataset.rop3Menu, 'open', 'GameMenu_OnMsgOpen @0x59108');
}
async function selectTab(tab) {
  for (let i = 0; i < tab; i += 1) { key('ArrowRight'); await room.flushFrames(8); }
}
async function openLeaf() {
  await press('Enter');
  await room.flushFrames(40);
  assert.ok(['char', 'keyword', 'timeline', 'opt', 'sys'].includes(room.canvas.dataset.rop3Leaf), 'a GameMenu leaf owns the element');
}
async function resetShell() {
  for (let i = 0; i < 6; i += 1) {
    const leaf = room.canvas.dataset.rop3Leaf;
    const menu = room.canvas.dataset.rop3Menu;
    if (leaf !== undefined && leaf !== 'closed') { await press('Escape'); await room.flushFrames(40); continue; }
    if (menu === 'open' || menu === 'closing') { await press('Escape'); await room.flushFrames(40); continue; }
    return;
  }
}

test('S06-17: interrupting the close and returning leaves no stale closing flag', async () => {
  await openMenu();
  assert.equal(room.canvas.dataset.rop3MenuTab, '0');
  await press('Escape'); // CLR -> UI2 close
  await room.flushFrames(1);
  assert.equal(room.canvas.dataset.rop3Menu, 'closing');
  key('Enter'); // OK in UI2 selects the current tab (GameMenu_KeyPressed @0x56520-@0x5652c)
  await room.flushFrames(40);
  assert.equal(room.canvas.dataset.rop3Leaf, 'char', 'the close was interrupted by the char leaf');
  await press('Escape'); // DetailMenu_Close
  await room.flushFrames(30);
  await press('Escape'); // must start a NEW close, not hit a stale flag
  await room.flushFrames(1);
  assert.equal(room.canvas.dataset.rop3Menu, 'closing', 'the second CLR drives UI2 again');
  await room.flushFrames(40);
  assert.equal(room.canvas.dataset.rop3Menu, 'closed', 'the menu really closes');
});

test('S06-18: closing a settled in-menu leaf restores UI3 and closes the paper (6->5)', async () => {
  await openMenu();
  await openLeaf();
  await room.flushFrames(30); // let the char paper settle at 6
  const before = room.canvas.dataset.rop3MenuPaper ?? '';
  await press('Escape'); // CLR on the char leaf -> DetailMenu_Close @0x59224
  await room.flushFrames(2);
  assert.match(String(room.canvas.dataset.rop3MenuUi), /^3->/, 'GameMenu_OnMsgOpen + changeGmUiState(3) @0x59258-70');
  assert.match(String(room.canvas.dataset.rop3MenuPaper), /^5:/, `GameMenu_closePaperMot 6->5 @0x521f8 (was ${before})`);
  assert.equal(room.canvas.dataset.rop3Leaf, 'closed');
});

test('S06-12: an op62 banner frame paints no room HUD band or clock strip', () => {
  const banners = room.samples.filter((s) => typeof s.title === 'string' && s.title.startsWith('banner:'));
  assert.ok(banners.length > 0, 'the opening script ran at least one op62 banner frame');
  const painted = banners.filter((s) => s.title !== 'banner:off');
  assert.ok(painted.length > 0, 'banner states 0..20 were painted');
  for (const s of painted) {
    assert.equal(s.hud, 'band:suppressed:title', `banner frame ${s.title}: EventMgr_Render owns the frame (no drawGameBotUI)`);
    assert.equal(s.clock, 'strip:suppressed:title', `banner frame ${s.title}: no GameFrame_drawTimer on the EventMgr frame`);
  }
});

test('S06-03: a HUD key held through cursor motion executes when the gate opens', async () => {
  await resetShell();
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  // Enter held across 1 frame enters Cursor mot == 1, which closes the KeyProc gate
  const cur = JSON.parse(room.canvas.dataset.rop3WorldCursor ?? '{}');
  assert.equal(cur.mot, 1, 'cursor in motion');
  key('3'); // pressed while Cursor_getCursorMot()==1 -> GameFrame_KeyPressed latches it
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x33', 'key 3 queued behind closed gate');
  await room.flushFrames(30);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'the latched key runs from the per-frame GameFrame_KeyProc once the gate opens');
  key('3');
  await room.flushFrames(8);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await resetShell();
});

test('S06-03: GameFrame_KeyReleased @0x511fc clears latch so a key released before gate opens does not fire', async () => {
  await resetShell();
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  // Cursor mot == 1 closes the gate. Press and release '3' while the gate is closed.
  const cur = JSON.parse(room.canvas.dataset.rop3WorldCursor ?? '{}');
  assert.equal(cur.mot, 1, 'cursor in motion');
  key('3');
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x33');
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  // The keyup synchronously clears the latch (_iKeyCode = -9999 @0x511fc).
  // When cursor motion finishes and gate reopens, the bag must NOT open.
  await room.flushFrames(31);
  assert.notEqual(room.canvas.dataset.rop3Leaf, 'item', 'bag never opened because release cleared latch');
  await resetShell();
});

test('S06-03: CLR/-16 respects latch: ArrowUp held rejects Escape and 3 queued rejects Escape', async () => {
  await resetShell();
  // Probe E: ArrowUp held (latch occupied -> key rejected @0x50584)
  key('ArrowUp');
  key('Escape');
  assert.notEqual(room.canvas.dataset.rop3Menu, 'open', 'Escape rejected while ArrowUp occupies latch @0x50584');
  room.doc.dispatch('keyup', { key: 'ArrowUp', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(2);
  await resetShell();

  // Probe E2: 3 queued while gate closed, then Escape in same frame
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  key('3'); // queued
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x33');
  key('Escape'); // rejected while 3 occupies latch
  assert.notEqual(room.canvas.dataset.rop3Menu, 'open', 'Escape rejected while 3 occupies latch');
  await room.flushFrames(31);
  await resetShell();
});

test('S06-03: CLR/-16 queues when gate is closed and HUD tap bypasses key latch', async () => {
  await resetShell();
  const tapSoftkey = () => { room.canvas.fire('pointerdown', 210, 385); room.canvas.fire('pointerup', 210, 385); };
  // Native rule (MainFrame_PointPress @0x6e464): HUD taps bypass the key latch and queue via touch path
  key('ArrowUp');
  tapSoftkey();
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:0x-10:queued', 'HUD tap queues via touch path bypassing key latch');
  room.doc.dispatch('keyup', { key: 'ArrowUp', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(2);
  assert.equal(room.canvas.dataset.rop3Menu, 'open', 'GameMenu opens after keyup and frames');
  await resetShell();

  // Gate closed: tapSoftkey (-16) queues and opens GameMenu after gate reopens
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  tapSoftkey();
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:0x-10:queued', 'act 15005 queued behind closed gate');
  assert.notEqual(room.canvas.dataset.rop3Menu, 'open', 'GameMenu not opened yet');
  await room.flushFrames(31);
  assert.equal(room.canvas.dataset.rop3Menu, 'open', 'GameMenu opens once gate opens');
  await resetShell();
});

test('S06-03: GameFrame_KeyPressed keeps ONE latch — a second press is rejected and the first still runs', () => {
  // Real VM latch/KeyProc owner (the host hudKey seam delegates to it).
  const map = { id: 92, sceneId: 92, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, functions: { count: 0, chunks: [] }, strings: { entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageIds: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(92);
  const fired = [];
  s.world3HudKey = (k) => fired.push(k);
  s.game.titleBannerStep = 0; // banner gate closed (@0x50f18: bit 7 clear)
  assert.equal(s.world3KeyDown(0x33, 0), true, 'KeyPressed(3) latches the free word');
  assert.equal(s.world3KeyDown(-1, 10), false, 'KeyPressed(UP) is rejected while the one latch is occupied @0x50584');
  assert.equal(s._world3KeyProc(), false, 'the closed banner gate keeps the latch (@0x50f20 pop without the consume store)');
  assert.equal(s._world3Key, 0x33, 'the queued 3 survives the rejected UP and the blocked frame');
  s.game.titleBannerStep = -1; // banner gate opens
  assert.equal(s._world3KeyProc(), true, 'the next KeyProc runs the retained key');
  assert.deepEqual(fired, [0x33], 'the bag shortcut (0x33) is the key that fires, not UP');
});

test('S06-03: with an open gate, KeyPressed(1) latches and rejects a second key before the tick', async () => {
  await resetShell();
  key('1');
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x31', 'key 1 latched in pending state');
  key('ArrowUp');
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x31', 'ArrowUp is rejected while latch is occupied @0x50584');
  await room.flushFrames(2);
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:0x31:world:cursor-reset:open', 'latch cleared after KeyProc runs key 1 @0x5112c');
  await resetShell();
});

test('S06-03b: an idle HUD shortcut keydown only latches and dispatches on next frame process', async () => {
  await resetShell();
  delete room.canvas.dataset.rop3QmFrame; // a stale frame from an earlier bag is not this bag's first ink
  key('3');
  // GameFrame_KeyPressed @0x50554 only latches the shortcut into _world3Key;
  // immediately after keydown, leaf is not yet opened before GameFrame_Process runs.
  assert.notEqual(room.canvas.dataset.rop3Leaf, 'item', 'keydown only latches shortcut; leaf not open yet');
  // The next GameFrame_Process runs KeyProc @0x50ed8 and arms the leaf; the
  // bag's first ink is frame 0 (QuickMenu_initFrame reset + firstPaint) once
  // the host's asynchronous room snapshot capture resolves.
  let firstBagFrame = null;
  for (let i = 0; i < 8 && firstBagFrame === null; i += 1) {
    await room.flushFrames(1);
    if (room.canvas.dataset.rop3QmFrame !== undefined) firstBagFrame = room.canvas.dataset.rop3QmFrame;
  }
  try {
    assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'leaf open on next GameFrame_Process');
    assert.equal(firstBagFrame, '0', 'first painted bag frame is 0 (QuickMenu_initFrame @0x87e64 resets word inside Process)');
  } finally {
    // Close bag
    key('3');
    await room.flushFrames(8);
    room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
    await room.flushFrames(4);
    await resetShell();
  }
});

test('S06-08: keys 7/9 stay inside the open bag', async () => {
  await resetShell();
  key('3');
  await room.flushFrames(10);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item');
  await press('7');
  await room.flushFrames(6);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'QuickMenu_InvenKey @0x897fc has no 0x37 arm');
  await press('9');
  await room.flushFrames(6);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'nor a 0x39 arm');
  key('3');
  await room.flushFrames(6);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
});

test('S06-10: the first painted bag frame is frame 0 (slide-in y = -103)', async () => {
  await resetShell();
  delete room.canvas.dataset.rop3QmFrame;
  key('3');
  let first = null;
  for (let i = 0; i < 25 && first === null; i += 1) {
    await room.flushFrames(1);
    first = room.canvas.dataset.rop3QmFrame ?? null;
  }
  try {
    assert.equal(first, '0', 'QuickMenu_Render reads the reset frame 0 on first paint (QuickMenu_initFrame @0x87e64)');
  } finally {
    key('3');
    await room.flushFrames(8);
    room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
    await room.flushFrames(4);
    await resetShell();
  }
});

test('S06-19: CLR leaves the manual-save notice, and the next SysMenu entry cancels it', async () => {
  await resetShell();
  await openMenu();
  await selectTab(4);
  await press('Enter'); // SysMenu leaf
  await room.flushFrames(40);
  assert.equal(room.canvas.dataset.rop3Leaf, 'sys');
  key('ArrowDown'); await room.flushFrames(4);
  await press('Enter'); // Save row 1 -> SysMenu_select @0x56774 starts the save
  await room.flushFrames(0);
  assert.equal(room.canvas.dataset.rop3Quicksave, 'saving');
  await press('Escape'); // SysMenu_KeyPressed -16 @0x59760 tail-calls DetailMenu_Close
  await room.flushFrames(1);
  assert.equal(room.canvas.dataset.rop3Leaf, 'closed', 'the save message is not modal for CLR');
  await room.flushFrames(12);
  assert.equal(room.canvas.dataset.rop3Quicksave, 'saving', 'SysMenu_ProcessSave does not run with the leaf closed (write deferred)');
  await press('Enter'); // reopen the sys leaf -> SysMenu_OnMsgOpen @0x555e8 zeroes step/state
  await room.flushFrames(60);
  assert.equal(room.canvas.dataset.rop3Quicksave, 'idle',
    'SysMenu_OnMsgOpen @0x555e8-@0x555f4 cancels the parked notice; the deferred write never resumes');
  assert.equal(room.canvas.dataset.rop3MenuPopup, 'closed', 'the notice does not survive the entry');
  await press('Escape');
  await room.flushFrames(30);
  await press('Escape');
  await room.flushFrames(30);
  await resetShell();
});

function gmZone(act) {
  const rec = readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json')).records['td/T_D_GM'];
  const layout = decodeTouchLayout(Uint8Array.from(rec.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), { name: 'td/T_D_GM' });
  for (const pg of [0x0c, 0x0d]) {
    const page = layout.pages[pg];
    const z = page?.zones?.find((zn) => zn.act === act);
    if (z) return { x: Math.round((z.absX1 + z.absX2) / 2), y: Math.round((z.absY1 + z.absY2) / 2) };
  }
  return null;
}

test('S06-24: holding the timeline touch arrow repeats after 500 ms', async () => {
  await resetShell();
  await openMenu();
  await selectTab(2);
  await press('Enter');
  await room.flushFrames(80);
  assert.equal(room.canvas.dataset.rop3Leaf, 'timeline');
  const down = gmZone(15007);
  assert.ok(down, 'T_D_GM page 12/13 supplies the DOWN arrow');
  room.canvas.fire('pointerdown', down.x, down.y);
  room.canvas.fire('pointerup', down.x, down.y);
  await room.flushFrames(4);
  const start = Number(/time:(-?\d+)/.exec(room.canvas.dataset.rop3LeafExtra ?? '')?.[1]);
  assert.ok(Number.isInteger(start), 'the first tap publishes the live row');
  const realNow = Date.now;
  const baseNow = Date.now();
  let fakeNow = baseNow;
  Date.now = () => fakeNow;
  try {
    room.canvas.fire('pointerdown', down.x, down.y);
    for (let i = 0; i < 20; i += 1) { fakeNow += 100; await room.flushFrames(1); }
    const held = Number(/time:(-?\d+)/.exec(room.canvas.dataset.rop3LeafExtra ?? '')?.[1]);
    room.canvas.fire('pointerup', down.x, down.y);
    await room.flushFrames(4);
    assert.ok(held >= start + 2, `TimeLine_KeyProc @0x59f6c repeats after 500 ms (start ${start}, held ${held})`);
  } finally {
    const elapsedFake = fakeNow - baseNow;
    Date.now = () => realNow() + elapsedFake; // keep advancing with the frame wall clock
  }
  await press('Escape');
  await room.flushFrames(30);
  await press('Escape');
  await room.flushFrames(40);
});

test('S06-26: backgrounding over the bag keeps counting playtime', async () => {
  await resetShell();
  key('3');
  await room.flushFrames(10);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item');
  const before = Number(room.canvas.dataset.rop3PlayTimeMs ?? 0);
  const realNow = Date.now;
  const startNow = Date.now();
  let fake = startNow;
  Date.now = () => fake;
  try {
    room.doc.hidden = true;
    room.doc.dispatch('visibilitychange', {});
    fake += 10000;
    room.doc.hidden = false;
    room.doc.dispatch('visibilitychange', {});
  } finally {
    const elapsedFake = fake - startNow;
    Date.now = () => realNow() + elapsedFake; // keep advancing with the frame wall clock
  }
  // Native rule (classes.dex queueKey m188 @0x3cea8 / resume-on-GL m205 @0x3d254):
  // key input is dropped while guestPaused until the first resumed GL frame.
  await room.flushFrames(2);
  key('3'); // close the bag
  await room.flushFrames(6);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await press('Escape'); // open the menu -> PlaytimePause(1) folds the run
  await room.flushFrames(20);
  const after = Number(room.canvas.dataset.rop3PlayTimeMs ?? 0);
  assert.ok(after - before >= 9000, `hidden bag interval counted (before ${before}, after ${after})`);
  await press('Escape');
  await room.flushFrames(30);
});

test('S06-09: phone key 0 dismisses a QuickMenu failure page', async () => {
  await resetShell();
  key('3');
  await room.flushFrames(12);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item');
  key('ArrowDown'); room.doc.dispatch('keyup', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  key('ArrowLeft'); room.doc.dispatch('keyup', { key: 'ArrowLeft', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await press('Enter'); // disassemble a row-less item -> setState(5,0) @0x69e6c
  await room.flushFrames(8);
  assert.equal(room.canvas.dataset.rop3QmState, '5', 'the failure page owns the frame');
  await press('0'); // QuickMenu_KeyPressed @0x89a74: state5 -> setState(0,0), key value ignored
  await room.flushFrames(6);
  assert.equal(room.canvas.dataset.rop3QmState, '0', 'any phone key dismisses the failure page');
  await press('3');
  await room.flushFrames(8);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await resetShell();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-hud-clock-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-hud-clock-pause", async () => {
/**
 * Surface S06-03: Room timer still polls after HUD menu opens
 * Native rules:
 * - GameFrame_KeyProc @0x50ed8:
 *   - 0x51108: bl #0x500dc (GameFrame_TimerPause)
 *   - 0x51110: bl #0x4fde4 (RTimerPause)
 *   - 0x5111c: bl #0x89dbc (QuickMenu_OnMsgOpen)
 *   - 0x510f4: bl #0x87998 (MissionMenu_OnMsgOpen)
 *   - 0x51148: bl #0x86e04 (MiniMap_OnMsgOpen)
 *   - 0x511c0: bl #0x59108 (GameMenu_OnMsgOpen)
 * - MainFrame_Render @0x6e654: calls currently installed nBASE_Render (the new menu Render).
 *   GameFrame_drawTimer(0) @0x5129c is NOT called on the opening frame.
 *   Both chapter and R timers remain paused; no alarm or expiry is dispatched.
 */

function makeNavMap(funcs = []) {
  return {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: {
      count: 4,
      chunks: [
        { id: 0, position: 0, length: 1, hex: '00' },
        { id: 1, position: 0, length: 1, hex: '01' },
        { id: 2, position: 0, length: 1, hex: '02' },
        { id: 3, position: 0, length: 1, hex: '03' },
      ],
    },
    functions: {
      count: funcs.length,
      chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })),
    },
    strings: { entries: [] },
  };
}

function freshRoP3Session(funcs = []) {
  const map = makeNavMap(funcs);
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}

test('S06-03: HUD menu open (keys 0x33, 0x37, 0x39, -16) pauses room timers and suppresses timer poll on opening tick', () => {
  for (const hudKey of [0x33, 0x37, 0x39, -16]) {
    // Opcode 79 (screenFx ramp) for alarm handler in chunk 3
    const s = freshRoP3Session(['', '', '', '4f0101000000']);
    let menuOpen = false;
    s.world3Hooks = {
      keyArm: (k) => {
        if (k === hudKey) menuOpen = true;
      },
      isMenuOpen: () => menuOpen,
    };

    // 60-second timer with 1-second alarm for chunk 3
    runOp(s, 31, [60, 0, 0]);
    runOp(s, 34, [1, 0, 3]);
    s.pauseRoP3Timers(false);
    s.advanceGameClock(58900); // 1.1s left (not yet alarmed)
    assert.equal(s.game.timer2.paused, false, `timer unpaused before key 0x${hudKey.toString(16)}`);

    // Press HUD key and tick by 150ms (crosses 59000ms threshold to 59050ms)
    s.world3KeyDown(hudKey);
    s.tick(150);

    assert.equal(menuOpen, true, `key 0x${hudKey.toString(16)} should open menu`);
    assert.equal(s.game.timer2.paused, true, `timer must be paused when key 0x${hudKey.toString(16)} opens menu`);
    assert.equal(s.game.tickEvtNum, 3, `alarm event 3 must remain armed for key 0x${hudKey.toString(16)}`);
    assert.notEqual(s.wait, 'screenFx', `alarm event 3 must not dispatch behind menu for key 0x${hudKey.toString(16)}`);
  }
});

test('S06-03: HUD menu open runs straight-line Process tail (first-draw reset and situ check) before early return', () => {
  for (const hudKey of [0x33, 0x37, 0x39, -16]) {
    const s = freshRoP3Session(['']);
    s._parFirstDraw = true;
    let menuOpen = false;
    s.world3Hooks = {
      keyArm: (k) => {
        if (k === hudKey) menuOpen = true;
      },
      isMenuOpen: () => menuOpen,
    };

    s.world3KeyDown(hudKey);
    s.tick(50);

    assert.equal(menuOpen, true, `key 0x${hudKey.toString(16)} should open menu`);
    // Native GameFrame_Process @0x51eb0-@0x51ec8 runs checkSitu and first-draw reset even when menu opens
    assert.equal(s._parFirstDraw, false, `GameFrame_Process @0x51ec0 must reset _parFirstDraw on opening tick for key 0x${hudKey.toString(16)}`);
  }
});

test('S06-03: host menu open points pause room timers', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const appSrc = fs.readFileSync(path.resolve('src/packs/rop3/index.js'), 'utf8');

  assert.match(appSrc, /if \(kind === 'mission'\) \{\s*try \{\s*rop3Session\.pauseRoP3Timers\(true\);/);
  assert.match(appSrc, /\} else if \(kind === 'minimap'\) \{\s*try \{\s*rop3Session\.pauseRoP3Timers\(true\);/);
  assert.match(appSrc, /GameFrame_TimerPause.*GameFrame_RTimerPause.*pauseRoP3Timers\(true\)/s);
  assert.match(appSrc, /function rop3PauseOwnerClocks\(\) \{[\s\S]*?rop3Session\.pauseRoP3Timers\(true\);/);
  assert.match(appSrc, /function rop3OpenGameMenu\(\) \{[\s\S]*?const finishOpen = \(\) => \{\s*try \{ (?:if \(typeof rop3PauseOwnerClocks === 'function'\) )?rop3PauseOwnerClocks\(\); \}/);
  assert.match(appSrc, /isMenuOpen:\s*\(\)\s*=>\s*rop3Shell\.leaf\s*!==\s*null\s*\|\|\s*rop3Shell\.menu\s*!==\s*null/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-hud.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-hud", async () => {
// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
      const ROOT = __imp_1_ROOT;
/** S06 — HUD band arms (`GameFrame_drawUIBack @0x50710`). */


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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-menu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-menu", async () => {
/** S06 — in-game GameMenu touch/key gates (`GameMenu_checkTouchPoint @0x565d8`). */


test('S06-16: only the tab acts 15000..15004 are dropped in UI2; centre 15007 still selects', () => {
  for (const act of [15000, 15001, 15002, 15003, 15004]) {
    assert.deepEqual(gameMenuActOutcome(act, { state: 2, currentTab: 0 }), { kind: 'drop' },
      `act ${act}: @0x56638-@0x56648 tests gmUiState==2`);
  }
  assert.deepEqual(gameMenuActOutcome(15007, { state: 2, currentTab: 0 }),
    { kind: 'key', key: -5 },
    'act 15007 @0x566a0 tests state==1 only, then sends OK @0x566b4');
  assert.deepEqual(gameMenuActOutcome(15007, { state: 1, currentTab: 0 }), { kind: 'drop' },
    'the open animation still refuses the centre touch');
  assert.deepEqual(gameMenuActOutcome(15005, { state: 2 }), { kind: 'key', key: -16 },
    'act 15005 has no state guard @0x566c0');
  assert.deepEqual(gameMenuActOutcome(15006, { state: 2 }), { kind: 'key', key: -16 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-mission-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-mission-order", async () => {
/**
 * Surface S06-04: Mission toast starts one frame late when room processing earns the mission
 * Native rules:
 * - GameFrame_Process @0x51e64: queued key is processed by GameFrame_KeyProc @0x51ed4
 *   before MainFrame_Render. Key '3' at @0x5111c opens QuickMenu.
 * - QuickMenu_OnMsgOpen @0x89ea0 calls GameData_incInvenCnt @0x4f0b4.
 *   On exactly the 30th bag opening, 0x4f0f0 tails to GameData_setMissionSwitch(7, 1),
 *   which pushes mission 7 via MissionData_pushData @0x4edd4.
 * - MainFrame_Render @0x6e654: 0x6e664..0x6e66c invokes current element Render;
 *   0x6e674 tails to MissionData_drawPop in the SAME callback.
 *   Its initial queue-consume at 0x34a58 and state-0 paint at 0x34ad8..0x34b34
 *   draw (249, 8, 50, 0, id 7) immediately in the same frame.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/index.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

test('S06-04: rop3Pump invokes rop3GameSlice() and runs rop3MissionPopSlice() after room processing', () => {
  const pumpStart = appSrc.indexOf('function rop3Pump(ts) {');
  const pumpEnd = appSrc.indexOf('// ================= RO P3 WORLD INPUT');
  assert.ok(pumpStart !== -1 && pumpEnd > pumpStart, 'rop3Pump must exist in app.js');
  const pump = appSrc.slice(pumpStart, pumpEnd);

  const gameSliceCallIdx = pump.indexOf('rop3GameSlice();');
  assert.ok(gameSliceCallIdx !== -1, 'rop3GameSlice() must be invoked in rop3Pump');
  assert.equal(
    pump.indexOf('rop3MissionPopSlice();'),
    -1,
    'rop3Pump must not advance MissionData_drawPop ahead of rop3GameSlice (S17-V01)',
  );

  const sliceStart = appSrc.indexOf('async function rop3GameSlice() {');
  const sliceEnd = appSrc.indexOf('function rop3PaintFrame(', sliceStart);
  assert.ok(sliceStart !== -1 && sliceEnd > sliceStart, 'rop3GameSlice must exist in app.js');
  const gameSlice = appSrc.slice(sliceStart, sliceEnd);

  const roomTickIdx = gameSlice.indexOf('rop3.session.tick(sliceWallMs);');
  const bagMissionPopIdx = gameSlice.indexOf('rop3MissionPopSlice();', roomTickIdx);
  const tailMissionPopIdx = gameSlice.lastIndexOf('rop3MissionPopSlice();');
  assert.ok(roomTickIdx !== -1, 'rop3GameSlice must run rop3.session.tick(sliceWallMs)');
  assert.ok(
    roomTickIdx < bagMissionPopIdx && bagMissionPopIdx < tailMissionPopIdx,
    `room tick (${roomTickIdx}) must precede both bag (${bagMissionPopIdx}) and tail (${tailMissionPopIdx}) rop3MissionPopSlice() calls`,
  );
});

test('S06-04: mission unlocked during room slice starts toast in the same scheduled frame', async () => {
  let pumpSource = '';
  let gameSliceSource = '';
  let missionPopSliceSource = '';
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration') {
      if (node.id?.name === 'rop3Pump') pumpSource = appSrc.slice(...node.range);
      if (node.id?.name === 'rop3GameSlice') gameSliceSource = appSrc.slice(...node.range);
      if (node.id?.name === 'rop3MissionPopSlice') missionPopSliceSource = appSrc.slice(...node.range);
    }
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) val.forEach(walk);
      else if (val?.type) walk(val);
    }
  })(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

  assert.ok(pumpSource.length > 0, 'extracted rop3Pump');
  assert.ok(gameSliceSource.length > 0, 'extracted rop3GameSlice');
  assert.ok(missionPopSliceSource.length > 0, 'extracted rop3MissionPopSlice');

  const missionPop = createRoP3MissionPop();
  const session = {
    mapId: 1,
    wait: null,
    funcQueue: [],
    game: {
      missionPushLog: [],
    },
    _hostPumpDeadline: 0,
    snapshot: () => ({ wait: null }),
    tick: () => {
      // 30th bag opening pushes mission 7 during room key processing and opens QuickMenu
      session.game.missionPushLog.push(7);
      ctx.rop3Shell.leaf = { kind: 'item' };
    },
  };
  const canvas = {
    width: 240,
    dataset: {},
  };

  const ctx = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3PumpLastTs: 0,
    rop3FramePeriodMs: 50,
    rop3SliceBusy: false,
    canvas,
    rop3GameStarted: true,
    rop3: { session, syncSceneFromVm: () => {} },
    rop3Fx: { lastMap: 1, landingAnchor: false },
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { saves: {}, audio: { poll: () => {}, handle: () => {} } },
    rop3MissionPop: missionPop,
    rop3MissionPopDrain: () => {
      const log = session.game.missionPushLog;
      if (Array.isArray(log) && log.length > 0) {
        for (const id of log.splice(0)) pushRoP3MissionPop(missionPop, id);
      }
    },
    stepRoP3MissionPop,
    rop3MissionPopPaint: () => {},
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3RenderRoomWithBand: () => {},
    rop3PublishWorld3Dispatch: () => {},
    drainRoP3Audio: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    publishRoP3VmState: () => {},
    rop3PaintWaitOverlays: () => {},
    syncRoP3SelectMount: () => {},
    requestAnimationFrame: () => {},
    rop3RoomWallPendingMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PumpWallLastMs: 0,
    rop3PumpPerfLastMs: 0,
    rop3ShowRoomAnchorMs: null,
  };

  const decls = 'var rop3SliceBusy = false, rop3RoomWallPendingMs = 0, rop3PlayWallPendingMs = 0, rop3RoomWallFracMs = 0, rop3PumpWallLastMs = 0, rop3PumpPerfLastMs = 0, rop3ShowRoomAnchorMs = null;';
  vm.runInContext(
    `${decls}\n${missionPopSliceSource}\n${gameSliceSource}\n${pumpSource}\nglobalThis.pump = rop3Pump;`,
    vm.createContext(ctx)
  );

  // Prime deadline at t = 0, then deliver frame at t = 50ms
  await ctx.pump(0);
  await ctx.pump(50);

  // In the same frame, mission toast must have started (frame 0: x=249, y=8, alpha=50, id=7)
  assert.equal(canvas.dataset.rop3HostError, undefined);
  const draw = JSON.parse(canvas.dataset.rop3MissionPop || 'null');
  assert.ok(draw, 'mission toast must not be idle or null on the frame the mission is unlocked');
  assert.equal(draw.id, 7, 'toast id must be 7');
  assert.equal(draw.x, 249, 'toast first slide frame x must be 249');
  assert.equal(draw.y, 8, 'toast first slide frame y must be 8');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-mission.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-mission", async () => {
// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S06 — MissionData_drawPop @0x349e0 (mission-complete toast). */


function runUntil(q, pred, max = 200) {
  for (let i = 0; i < max; i += 1) {
    const f = stepRoP3MissionPop(q, 240);
    if (pred(f, q)) return f;
  }
  throw new Error('mission pop frame not reached');
}

test('S06-04: the state-2 swap frame still paints the OLD mission id', () => {
  const q = createRoP3MissionPop();
  pushRoP3MissionPop(q, 1);
  pushRoP3MissionPop(q, 2);
  const swap = runUntil(q, (f) => f && f.state === 2 && f.id !== null);
  assert.equal(swap.id, 1, 'MissionData_drawBase @0x34b94 runs before MissionData_popData @0x34bac on the swap frame');
  assert.equal(swap.alpha2, 0x32, 'the swap frame keeps alpha2 50');
  const next = runUntil(q, (f) => f && f.state === 1);
  assert.equal(next.id, 2, 'the following held frame paints the popped id at full text alpha');
  assert.equal(next.alpha2, 0x64);
});

function textPaint(frame, { background = 0x000000, text = (op) => (op.role === 'title' ? '인벤토러' : '달성') } = {}) {
  // One 16x11 glyph pixel at the pen origin for both lines.
  const bytes = new Uint8Array(22);
  bytes[0] = 0x80;
  const glyph = { kind: 'korean', index: 0, unicode: '가', bytes, advance: 11 };
  const font = {
    font: { glyphForChar: () => glyph },
    layout: (rawText, opts) => {
      const len = [...rawText].length;
      const items = [...rawText].map((ch, i) => ({
        kind: 'glyph', char: ch, x: i * 11, drawX: i * 11, advance: 11, color: opts.defaultColor,
      }));
      return {
        pages: [{ lines: [{ width: len * 11, lineIndex: 0, items }] }],
      };
    },
    drawPage: () => { throw new Error('mission text must use the 565 pixel path'); },
  };
  const canvas = makeCanvas(240, 400);
  if (background) {
    canvas.fillStyle = `#${background.toString(16).padStart(6, '0')}`;
    canvas.fillRect(0, 0, 240, 400);
  }
  const ops = describeRoP3MissionPopDraw(frame).filter((o) => o.kind === 'text');
  paintRoP3MissionPop(canvas, ops, { font, text });
  const wordAt = (x, y) => {
    const d = (y * 240 + x) * 4;
    return ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
  };
  return { ops, wordAt };
}

test('S06-01: MissionData_drawBase @0x34694 right-aligned text starts at X-(1+advances)', () => {
  // Native MissionData_drawBase @0x34844-0x34854: ItemData_DrawTextAnchor at (x-30, y+13), anchor 2.
  // HF_GetWidth2 @0x62e64 starts width at 1, adding advance for each glyph.
  // For '인벤토러' (4 glyphs x 11 = 44 + 1 = 45), at X=210 text starts at 165 (native) not 166.
  // For '달성' (2 glyphs x 11 = 22 + 1 = 23), at X=240 label starts at 217 (native) not 218.
  const hold = textPaint({ x: 240, y: 8, alpha: 0x64, alpha2: 0x64, id: 7 });
  assert.equal(hold.wordAt(165, 21), 0xA512, '인벤토러 begins at x=165');
  assert.equal(hold.wordAt(217, 21), 0xACAD, '달성 begins at x=217');
});

test('S06-V01: mission-toast text is the HF_DrawPixel 565 blend (100 = opaque sentinel, 50 raw-byte fade)', () => {
  const exit = textPaint({ x: 240, y: 8, alpha: 0x32, alpha2: 0x32, id: 1 }, { text: () => '가' });
  assert.equal(exit.ops.length, 2);
  assert.equal(exit.ops[0].alphaByte, 0x32, '@0x34804-@0x34810 passes alpha2 unchanged');
  // title (x-0x1e => right-anchored left 198 via HF_GetWidth2 11+1) and label (x => left 228) atop (…, y+0xd = 21).
  // S12-04: native HF width includes initial 1 (HF_GetWidth2 @0x62e64), so 210 - 12 = 198, 240 - 12 = 228.
  assert.equal(exit.wordAt(198, 21), 0x20E3, 'raw #a7a090 * 50 over black truncated to 565');
  assert.equal(exit.wordAt(228, 21), 0x20E2, 'raw #ac9669 * 50 over black truncated to 565');
  const hold = textPaint({ x: 240, y: 8, alpha: 0x64, alpha2: 0x64, id: 1 }, { text: () => '가' });
  assert.equal(hold.wordAt(198, 21), 0xA512, 'alpha2 == 100 leaves the opaque pen (packed #a7a090)');
  assert.equal(hold.wordAt(228, 21), 0xACAD, 'packed #ac9669');
});

test('S06-V02: mission-toast glyph colours reach the pen through HF_SetColor 565', () => {
  const { ops, wordAt } = textPaint({ x: 240, y: 8, alpha: 0x64, alpha2: 0x64, id: 1 }, { text: () => '가' });
  assert.deepEqual(ops.map((o) => o.color), ['#a7a090', '#ac9669'], 'the resource literals stay in the descriptor');
  assert.equal(wordAt(198, 21), 0xA512, '#a7a090 -> 565 0xa512 (expanded #a5a294)');
  assert.equal(wordAt(228, 21), 0xACAD, '#ac9669 -> 565 0xacad (expanded #ad966b)');
});

test('S12-04: Mission achievement toast title and label right alignment uses native 1-based HF width (MissionData_drawBase @0x34694, HF_GetWidth2 @0x62e64)', () => {
  // MissionData_drawBase @0x34694:
  // - 0x34854: ItemData_DrawTextAnchor at x-30, anchor 2 for mission title
  // - 0x34894: HF_DrawTextAnchorH at x, anchor 2 for T_SYS[23] (달성)
  // At popup x=240, popup y=8:
  // Title anchor is 210, y is 21 (8 + 0xd)
  // Label anchor is 240, y is 21 (8 + 0xd)
  const bytes = new Uint8Array(22);
  bytes[0] = 0x80; // pixel at (0, 0) of the glyph
  const glyph = { kind: 'korean', index: 0, unicode: '가', bytes, advance: 11 };
  const font = {
    font: { glyphForChar: () => glyph },
    layout: (text, opts) => layoutRoP3Text(text, opts),
  };
  const canvas = makeCanvas(240, 400);
  const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 100, alpha2: 100, id: 0 }).filter((o) => o.kind === 'text');
  paintRoP3MissionPop(canvas, ops, {
    font,
    text: (op) => (op.role === 'title' ? '조합의 기본' : '달성'),
  });

  // Find minimum x coordinate of non-black pixels in title and label regions
  let titleMinX = 240;
  let labelMinX = 240;
  for (let y = 21; y < 21 + 16; y += 1) {
    for (let x = 130; x < 240; x += 1) {
      const idx = (y * 240 + x) * 4;
      const isInk = (canvas.px[idx] | canvas.px[idx + 1] | canvas.px[idx + 2]) !== 0;
      if (isInk) {
        if (x < 210) titleMinX = Math.min(titleMinX, x);
        else labelMinX = Math.min(labelMinX, x);
      }
    }
  }

  assert.equal(titleMinX, 150, '조합의 기본 ink starts at x=150 (native 210 - 60), not 151');
  assert.equal(labelMinX, 217, '달성 ink starts at x=217 (native 240 - 23), not 218');
});

test('S12-V04: taps during mission notebook opening animation are retained and consumed when paper settles (MissionMenu_Render @0x8784c, MissionMenu_checkTouchPoint @0x866d4)', async () => {
  const events = [];
  const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
  const slice = (startText, endText) => {
    const start = source.indexOf(startText);
    const end = source.indexOf(endText, start);
    assert.ok(start >= 0 && end > start, `${startText} slice`);
    return source.slice(start, end);
  };
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  const nb = {
    mm: { cur: 0, count: 20, perPage: 5, pages: 4 },
    tdPage: 10,
    paperOpen: 15,
  };
  const paper = {
    paperMot: 15,
    changePaperState(m) { this.paperMot = m; },
    isMoving() { return this.paperMot !== 17; },
  };
  const leaf = { kind: 'mission', cursor: 0, nb, paper, touchGen: 0 };
  const shell = { leaf, menu: null };

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3FramePeriodMs: 50,
    rop3NotebookBusy: false,
    rop3ShellPendingTap: null,
    rop3CatNs: { ROP3_TEXT_BANKS: [] },
    rop3Catalogs: null,
    rop3NotebookTextOf: () => '',
    rop3ShellText: () => '',
    ROP3_MINIMAP_RES_HOLDERS: null,
    rop3SafeSwitch: (fn) => fn(),
    getSwitchMissionRop3: () => 0,
    describeRoP3MissionNative: () => [],
    describeRoP3MiniMapNative: () => [],
    rop3BankAct: (_bank, page, lx, ly) => (page === 10 && lx === 75 && ly === 193 ? 15004 : -1),
    nbMissionTap: (st, act) => {
      events.push(`act:${act}@paper=${paper.paperMot}`);
      if (act === 15004) {
        st.mm.cur = 1;
        return { kind: 'cursor', idx: 1 };
      }
      return { kind: 'none' };
    },
    rop3NotebookKeyNative: () => 'none',
    rop3: {
      session: { game: {} },
      async paintNotebookHud() {
        events.push(`paint:cursor=${leaf.cursor}:paper=${paper.paperMot}`);
        return { calls: [] };
      },
    },
  });

  const syncCode = slice('    function rop3MissionSync(leaf) {', '    /** MissionMenu_KeyPressed');
  const sliceCode = slice('    let rop3NotebookBusy = false;', '    // ---- in-game notebook leaves');
  const tapCode = slice('    function rop3LeafTap(lx, ly, storedAct = undefined) {', '    /* ---------------- out-of-game collection');

  const api = vm.runInContext(`
${syncCode}
${sliceCode}
${tapCode}
({ slice: rop3NotebookSlice, tap: rop3LeafTap });
`, context);

  // 1. While paper is opening (motion 15), tap cell 1 at (75, 193)
  const res = api.tap(75, 193);
  assert.equal(res, 'paper-moving', 'tap during motion 15 returns paper-moving');
  assert.equal(leaf.cursor, 0, 'cursor is untouched during opening');
  assert.deepEqual(events, [], 'no act executed at tap instant');

  // 2. Frame 1: paper is still opening (motion 15)
  api.slice();
  await flush();
  assert.equal(leaf.cursor, 0, 'cursor stays 0 during moving render tail');
  assert.deepEqual(events, ['paint:cursor=0:paper=15'], 'first frame paints old state, act is not consumed');

  // 3. Frame 2: paper settles to 17
  paper.paperMot = 17;
  api.slice();
  await flush();
  // Settled render paints cursor 0, then render tail consumes queued act (15004) -> cursor moves to 1
  assert.equal(leaf.cursor, 1, 'render tail consumes act 15004, updating cursor to 1');
  assert.deepEqual(events, [
    'paint:cursor=0:paper=15',
    'paint:cursor=0:paper=17',
    'act:15004@paper=17',
  ]);

  // 4. Frame 3: next frame paints with cursor 1
  api.slice();
  await flush();
  assert.deepEqual(events, [
    'paint:cursor=0:paper=15',
    'paint:cursor=0:paper=17',
    'act:15004@paper=17',
    'paint:cursor=1:paper=17',
  ], 'subsequent frame paints with cursor 1');
});

test('S12-V04: a miss during opening animation overwrites and clears pending tap (stuOnEvent @0x8fd74)', async () => {
  const events = [];
  const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
  const slice = (startText, endText) => {
    const start = source.indexOf(startText);
    const end = source.indexOf(endText, start);
    assert.ok(start >= 0 && end > start, `${startText} slice`);
    return source.slice(start, end);
  };
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  const nb = {
    mm: { cur: 0, count: 20, perPage: 5, pages: 4 },
    tdPage: 10,
    paperOpen: 15,
  };
  const paper = {
    paperMot: 15,
    changePaperState(m) { this.paperMot = m; },
    isMoving() { return this.paperMot !== 17; },
  };
  const leaf = { kind: 'mission', cursor: 0, nb, paper, touchGen: 0 };
  const shell = { leaf, menu: null };

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3FramePeriodMs: 50,
    rop3NotebookBusy: false,
    rop3ShellPendingTap: null,
    rop3CatNs: { ROP3_TEXT_BANKS: [] },
    rop3Catalogs: null,
    rop3NotebookTextOf: () => '',
    rop3ShellText: () => '',
    ROP3_MINIMAP_RES_HOLDERS: null,
    rop3SafeSwitch: (fn) => fn(),
    getSwitchMissionRop3: () => 0,
    describeRoP3MissionNative: () => [],
    describeRoP3MiniMapNative: () => [],
    rop3BankAct: (_bank, page, lx, ly) => (page === 10 && lx === 75 && ly === 193 ? 15004 : -1),
    nbMissionTap: (st, act) => {
      events.push(`act:${act}`);
      if (act === 15004) st.mm.cur = 1;
      return { kind: 'cursor', idx: 1 };
    },
    rop3NotebookKeyNative: () => 'none',
    rop3: {
      session: { game: {} },
      async paintNotebookHud() {
        events.push(`paint:cursor=${leaf.cursor}:paper=${paper.paperMot}`);
        return { calls: [] };
      },
    },
  });

  const syncCode = slice('    function rop3MissionSync(leaf) {', '    /** MissionMenu_KeyPressed');
  const sliceCode = slice('    let rop3NotebookBusy = false;', '    // ---- in-game notebook leaves');
  const tapCode = slice('    function rop3LeafTap(lx, ly, storedAct = undefined) {', '    /* ---------------- out-of-game collection');

  const api = vm.runInContext(`
${syncCode}
${sliceCode}
${tapCode}
({ slice: rop3NotebookSlice, tap: rop3LeafTap });
`, context);

  // 1. Tap cell 1 during opening (queues tap)
  assert.equal(api.tap(75, 193), 'paper-moving');
  // 2. Miss during opening (clears queued tap)
  assert.equal(api.tap(0, 0), 'miss');

  // 3. Paper settles to 17
  paper.paperMot = 17;
  api.slice();
  await flush();

  // The queued tap was cancelled by the miss, so cursor stays 0
  assert.equal(leaf.cursor, 0, 'cursor remains 0 because miss cancelled pending tap');
  assert.deepEqual(events, ['paint:cursor=0:paper=17']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-opening-draw-count.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-opening-draw-count", async () => {
/**
 * Surface S06-V01: Opening a HUD menu runs an extra room draw; notebooks also count the frame twice
 * Native rules:
 * - MainFrame_Process @0x6e4d8: 0x6e4e0-0x6e504 increments the single shared word once,
 *   then GameFrame_Process installs the notebook owner.
 * - MissionMenu_Render @0x8784c (0x87870-0x8787c) calls Map_drawMap(0) then paper.
 *   MiniMap_Render @0x86bdc-0x86be4 likewise draws the room once. Neither Render calls MainFrame_Process.
 * - Map_drawBgi @0x72d14: walks only on an even MainFrame count.
 *   Count 1 leaves offset 0; count 2 advances 0->1.
 * - GameMenu_OnMsgOpen @0x59108 (0x5915c-0x59174) draws Map_drawMap(0), then blurs.
 *   The new GameMenu_Render does not draw the room again.
 *   With count 1 before CLR, records only Map_drawMap(0) at count 2.
 */

function makeNavMap() {
  return {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  };
}

function freshSession() {
  const map = makeNavMap();
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S06-V01: HUD notebook opening frame: room is not drawn in old tick, and notebook opening render does not double-increment frame count', () => {
  const s = freshSession();
  s.resetMainFrameCount();
  assert.equal(s._mainFrameCount, 0);

  const drawCalls = [];
  const origDraw = s._world3DrawMap.bind(s);
  s._world3DrawMap = function (cursor) {
    drawCalls.push({ cursor, count: s._mainFrameCount });
    return origDraw(cursor);
  };

  let menuOpened = false;
  s.world3Hooks = {
    keyArm: (k) => {
      if (k === 0x37) menuOpened = true;
    },
    isMenuOpen: () => menuOpened,
  };

  // Press HUD 7 (mission)
  s.world3KeyDown(0x37);
  // Opening tick of the room: MainFrame_Process increments 0 -> 1, KeyProc opens menu
  s.tick(50);

  assert.equal(menuOpened, true, 'HUD 7 opened menu');
  // At base, _tickRoP3Core continued and called _world3DrawMap(1) at count 1
  assert.equal(drawCalls.length, 0, 'old room tick must not draw room after HUD menu opens');
  assert.equal(s._mainFrameCount, 1, 'MainFrame count must be 1 after opening tick');

  // Now simulated opening paintNotebookHud with stepMainFrame: false
  s.menuRenderFrame({ drawCursor: 0, elapsedMs: 0, stepMainFrame: false });
  assert.equal(drawCalls.length, 1, 'notebook opening render must draw room exactly once');
  assert.deepEqual(drawCalls[0], { cursor: 0, count: 1 }, 'room drawn with drawCursor: 0 at count 1');
  assert.equal(s._mainFrameCount, 1, 'MainFrame count must remain 1 (not double-incremented to 2)');
});

test('S06-V01: GameMenu opening frame: capture draws room once at count 2, old tick does not draw again', () => {
  const s = freshSession();
  s.resetMainFrameCount();
  s.mainFrameProcess(); // count becomes 1 before input
  assert.equal(s._mainFrameCount, 1);

  const drawCalls = [];
  const origDraw = s._world3DrawMap.bind(s);
  s._world3DrawMap = function (cursor) {
    drawCalls.push({ cursor, count: s._mainFrameCount });
    return origDraw(cursor);
  };

  let menuOpened = false;
  s.world3Hooks = {
    keyArm: (k) => {
      if (k === -16) {
        menuOpened = true;
        // GameMenu_OnMsgOpen @0x5915c draws Map_drawMap(0) during open
        s.menuRenderFrame({ drawCursor: 0, elapsedMs: 0, stepMainFrame: false });
      }
    },
    isMenuOpen: () => menuOpened,
  };

  s.world3KeyDown(-16);
  s.tick(50); // count 1 -> 2

  assert.equal(menuOpened, true, 'key -16 opened GameMenu');
  assert.equal(s._mainFrameCount, 2, 'MainFrame count is 2');
  // In native: only the capture draw occurs at count 2. No second drawMap(1).
  assert.equal(drawCalls.length, 1, 'exactly one room draw occurred during opening frame');
  assert.deepEqual(drawCalls[0], { cursor: 0, count: 2 }, 'drawMap(0) for blur snapshot at count 2');
});

test('S06-V01: boot.js and app.js wire stepMainFrame and elapsedMs on opening notebook render', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const bootSrc = fs.readFileSync(path.resolve('src/packs/rop3/core/boot.js'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/packs/rop3/index.js'), 'utf8');

  assert.match(bootSrc, /async function paintNotebookHud\(\{[\s\S]*?stepMainFrame = true[\s\S]*?\}\)/);
  assert.match(bootSrc, /session\.menuRenderFrame\(\{ drawCursor: 0, elapsedMs: elapsedMs \?\? undefined, stepMainFrame \}\);/);
  assert.match(appSrc, /const isFirst = leaf\.firstPaint === true;\s*leaf\.firstPaint = false;/);
  assert.match(appSrc, /elapsedMs: isFirst \? 0 : elapsedMs,\s*stepMainFrame: !isFirst,/);
});

test('S06-V01: live pump opening frames via actual rop3Pump + rop3GameSlice + production openers draw once with no double count', async () => {
  // Production path for both cases: the real rop3Pump dispatches the frame,
  // the real rop3GameSlice runs its entry rop3.stepMainFrame (the production
  // boot counter) and the room tick whose KeyProc opens the menu through the
  // production opener (rop3OpenLeaf for the notebook, rop3OpenGameMenu plus
  // its capture for the GameMenu), and the real opening slice consumes
  // firstPaint. Room paint, audio, saves and catalog strings are stubbed;
  // every count, draw record and firstPaint transition runs production code.

  // Opening notebook pump frame (HUD 7): GameFrame_Process installs the
  // notebook owner after the single MainFrame_Process increment @0x6e4d8
  // (0 -> 1); MissionMenu_Render @0x8784c draws Map_drawMap(0) once and
  // never increments the word again.
  {
    const live = createLivePump();
    live.session.resetMainFrameCount();
    assert.equal(live.session._mainFrameCount, 0);
    live.session.world3Hooks = {
      keyArm: (k) => { if (k === 0x37) live.ctx.rop3OpenLeaf('mission'); },
      isMenuOpen: () => !!live.ctx.rop3Shell.leaf,
    };
    live.session.world3KeyDown(0x37);
    await live.pump(1000);
    assert.equal(live.ctx.rop3Shell.leaf?.kind, 'mission', 'HUD 7 opens the mission notebook through the production opener');
    assert.equal(live.ctx.rop3Shell.leaf.firstPaint, false, 'opening notebook slice consumes firstPaint');
    assert.equal(live.session._mainFrameCount, 1, 'opening notebook pump frame counts exactly once (native +1, not +2)');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.draws, [{ cursor: 0, count: 1 }], 'opening notebook pump frame draws the room exactly once at count 1');
    assert.deepEqual(live.paints, [{ type: 'notebook', count: 1 }], 'opening notebook pump frame paints once at count 1');
  }

  // Opening GameMenu pump frame (CLR): the room tick counts 1 -> 2 and the
  // production GameMenu_OnMsgOpen path (captureGameMenuSnapshot,
  // Map_drawMap(0) @0x5915c-0x59160) draws once; the opening slice consumes
  // firstPaint without a second increment.
  {
    const live = createLivePump();
    live.session.resetMainFrameCount();
    live.session.mainFrameProcess(); // count 1 before input
    assert.equal(live.session._mainFrameCount, 1);
    live.session.world3Hooks = {
      keyArm: (k) => { if (k === -16) live.ctx.rop3OpenGameMenu(); },
      isMenuOpen: () => !!live.ctx.rop3Shell.menu,
    };
    live.session.world3KeyDown(-16);
    await live.pump(1000);
    assert.equal(live.ctx.rop3Shell.menu.firstPaint, false, 'opening GameMenu slice consumes firstPaint');
    assert.equal(live.session._mainFrameCount, 2, 'opening GameMenu pump frame counts exactly once (native +1, not +3)');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.draws, [{ cursor: 0, count: 2 }], 'opening GameMenu pump frame draws the room exactly once at count 2');
    assert.deepEqual(
      live.paints,
      [{ type: 'gamemenu', leaf: null, count: 2 }],
      'opening GameMenu pump frame paints once at count 2',
    );
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-quickmenu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-quickmenu", async () => {
      const ROOT = __imp_1_ROOT;
/** S06 — QuickMenu_KeyPressed @0x89a4c notice tails and touch bands. */


function bagQ(bag, sel, state = 1) {
  return {
    bag: [...bag, ...new Array(16 - bag.length).fill(-1)],
    sel, state, cur0: sel, held6: sel, anim: 0, count4: bag.length,
    menuCur: 0, passCur: 0, chars: 0, cm: [[7, 0], [5, 0]], disasm: -1,
  };
}

test('S06-06: the last result notice re-arms the bag tail, not the transient -1', () => {
  const q = bagQ([132, 136], -1, 1);
  const calls = rop3QmKey(q, -5, { nt: true, checkGetItemList: () => 0 });
  const cursor = calls.find((c) => c[0] === 'Cursor_setItemCursor');
  assert.deepEqual(cursor, ['Cursor_setItemCursor', 136, 1],
    'QuickMenu_KeyPressed @0x89b18-@0x89b54 uses Item_getItem(count-1) regardless of sel');
  assert.ok(calls.some((c) => c[0] === 'EventMgr_closeEvtPopup'));
  assert.ok(calls.some((c) => c[0] === 'GameFrame_SetElementFunc'));
});

test('S06-07: a raw notice tap (act -1) still advances the popup', () => {
  const q = bagQ([132, 136], 1, 1);
  const calls = rop3QmTap(q, -1, { nt: true });
  assert.deepEqual(calls, [['MainFrame_KeyPressed', -5]],
    'QuickMenu_checkTouchPoint @0x87b48/0x87c04 tests EventMgr_isNtPopup BEFORE the act range');
});

test('S06-08: QuickMenu and live room share MainFrame counter @0x6e4c4', () => {
  // QuickMenu_initFrame @0x87e64 zeroes MainFrame counter and sets q.frame = 0.
  const q = bagQ([132, 136], 0, 1);
  q.frame = 4;
  q.firstPaint = false;
  const calls = [];
  rop3QmSetState(q, 1, true, null, calls);
  assert.equal(q.frame, 0, 'full setState resets q.frame to 0');
  assert.equal(q.firstPaint, true, 'full setState resets q.firstPaint');
  // MainFrame_InitFrame @0x6e4c4 is internal to the native initFrame call; the
  // port applies the reset when the bag frame is painted (session._mainFrameCount
  // = q.frame), so no synthetic call is appended to the native call list.
  assert.ok(!calls.some((c) => c[0] === 'QuickMenu_initFrame'), 'no synthetic initFrame call entry');

  // Objects_drawObject @0x83c1c: kind-1 overlay advances on even frame count ((counter & 1) === 0).
  const wire = Uint8Array.from([
    0x00, 0x01, 0x01, 0x03, // flags/table, 1 action, 1 dir, 3 cells
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 0
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 1
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 2
  ]);
  const room = {
    imageResources: [0, 1],
    sprites: [],
    objects: { default: [], top: [{ offset: 0, resourceIndex: 1, x: 0, y: 0 }], bottom: [] },
  };
  const deps = (frameCount, motionStates) => ({
    parseDefinition: () => wire,
    containerChildren: () => [{ width: 10, height: 10 }],
    motionStates, advance: true, frameCount,
  });

  const states = new Map();
  const cellAt = (frameCount) => planRoomSprites3(room, deps(frameCount, states))[0]?.drawnCell;

  // Opening frame 0: frameCount = 0 (even) -> draws cell 0 and advances
  assert.equal(cellAt(q.frame), 0, 'opening frame 0 draws initial cell 0');

  // Following frame 1: frameCount = 1 (odd) -> draws cell 1, holds (gateOpen false)
  q.frame = 1;
  assert.equal(cellAt(q.frame), 1, 'following frame 1 draws cell 1 and holds');

  // Frame 2 without reset: would advance. But full setState resets counter to 0!
  rop3QmSetState(q, 1, true, null, calls);
  assert.equal(q.frame, 0, 'reset sets q.frame back to 0');
  assert.equal(cellAt(q.frame), 1, 'frame 0 draws current cell 1 and advances to 2');
  q.frame = 1;
  assert.equal(cellAt(q.frame), 2, 'subsequent frame 1 draws cell 2 and holds');
});

/** Real pack-3 boot on blank art buffers: the room/scene data is the shipped
 *  one, so the kind-1 object in the first room is the shipped visible one. */
function bootRenderer() {
  const dims = new Map(manifest().images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const ctx = makeCanvas(240, 400);
  return {
    ctx,
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 240, height: 320 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
}

async function firstRoomBoot() {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(ROOT, 'public', 'assets3', name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; guard < 8000; guard += 1) {
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50);
  return { boot, s };
}

test('S06-08b: the production bag painter drives the live room at the shared MainFrame counter @0x6e4c4', async () => {
  const { boot, s } = await firstRoomBoot();
  const firstRoomOps = s.world3Frame ?? [];
  assert.ok(firstRoomOps.some((o) => o.op === 'object' && o.kind === 1),
    'the shipped first room carries the visible kind-1 overlay whose cell gate reads MainFrame_Get @0x83c1c');
  const q = {
    bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  const paint = () => boot.paintQuickMenu({
    q, snapshot: null, elapsedMs: 0,
    text: () => '', itemName: () => '', itemDsc: () => '', charAt: () => -1, charName: () => '', charJob: () => '',
  });
  // Opening frame: QuickMenu_initFrame @0x87e64 zeroes MainFrame, and the SAME
  // frame's Render (Map_drawMap @0x89b80) reads 0, so the kind-1 overlay at
  // 0x83c1c takes the even-count arm and advances after drawing.
  s._mainFrameCount = 7; // a live-room value that must not leak into the bag frame
  q.frame = 0; q.firstPaint = true;
  await paint();
  assert.equal(s._mainFrameCount, 0, 'opening bag frame 0 is the room draw MainFrame counter');
  // Following frame: MainFrame_Process @0x6e4d8 counts to 1; the odd gate holds.
  q.frame = 1; q.firstPaint = false;
  await paint();
  assert.equal(s._mainFrameCount, 1, 'next bag frame 1 is the room draw MainFrame counter');
  // A later full setState emits QuickMenu_initFrame and resets the shared word.
  const calls = [];
  rop3QmSetState(q, 1, true, null, calls);
  assert.equal(q.frame, 0, 'QuickMenu_initFrame resets the bag frame');
  await paint();
  assert.equal(s._mainFrameCount, 0, 'full setState restarts the shared MainFrame counter at 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-boot-gameinfo.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-boot-gameinfo", async () => {
/** S07-01: Boot GameInfo rating splash (71 white frames with IMG_GRADE_12 + IMG_GAME_GRADE).
 *
 * Native evidence:
 * - onStartApp @ 0x84e8c: 0x84ef0 bl GameInfo_Initialize (0x3fa0c)
 * - GameInfo_Initialize @ 0x3fa0c: MainFrame[0]=0 @ 0x3fa1c; GM_LoadImage _imgGrade12 'i/IMG_GRADE_12' @ 0x3fa34,
 *   _imgViolence 'i/IMG_GAME_GRADE' @ 0x3fa48; tail b GameInfo_SetElementFunc
 * - GameInfo_Render @ 0x40468: white DM_FillRectRGB (mvn #0xff000000) @ 0x404a0;
 *   GM_DrawEffect _imgGrade12 (W-0x49=167, 2) anchor 0x21 @ 0x40528 (top-left: 97, 2);
 *   _imgViolence (W-2=238, 2) anchor 0x21 @ 0x40584 (top-left: 168, 2);
 *   cmp MainFrame[0], #0x46 (70) @ 0x40590, bgt GameInfo_Finalize @ 0x40448
 * - GameInfo_Finalize @ 0x40448: counter=0, GameInfo_freeRes, mov r0, #1, b EAFrame_OnMsgOpen @ 0x40464
 * - MainFrame_Process @ 0x6e4d8 increments MainFrame[0] before Render @ 0x6e514 => counters 1..71 drawn.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

async function bootPack3Splash() {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle]); },
    drawImage(img, x, y) { ops.push(['drawImage', img.__id ?? 'unknown', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y, this.fillStyle]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: (t) => { status.text = t; }, splash: true,
  });
  return { boot, renderer, status, ops };
}

test('S07-01: GameInfo rating splash runs for 71 frames with white fill and IMG_GRADE_12 + IMG_GAME_GRADE', async () => {
  const { boot, ops } = await bootPack3Splash();

  // Cold boot starts at GameInfo phase (onStartApp @ 0x84ef0 -> GameInfo_Initialize @ 0x3fa0c)
  assert.equal(boot.splashPhase(), 'gameinfo', 'initial splash phase must be gameinfo');

  for (let f = 1; f <= 71; f += 1) {
    ops.length = 0;
    boot.stepMainFrame(); // MainFrame_Process @ 0x6e4d8 before Render @ 0x6e514
    const r = await boot.paintTitle();
    assert.equal(r, 'splash', `frame ${f} must return splash`);
    if (f < 71) {
      assert.equal(boot.splashPhase(), 'gameinfo', `frame ${f} must be in gameinfo phase`);
    }
    assert.equal(boot.mainFrameNo(), f < 71 ? f : 0, `frame ${f} counter check`);

    // Input must be swallowed by MainFrame_NullKey during GameInfo
    assert.equal(boot.titleKey(-5), 'splash', 'key during GameInfo must be swallowed');

    // Audit check: 1 white fillRect, and 2 gm-images at native coords
    const audit = boot.titleLastAudit()?.audit ?? [];
    assert.deepEqual(audit.map((a) => a.kind), ['clear', 'gm-image', 'gm-image'], `frame ${f} audit kinds`);
    assert.equal(audit[1].bank, 'GRADE');
    assert.equal(audit[1].x, 97); // 240 - 73 - 70 = 97
    assert.equal(audit[1].y, 2);
    assert.equal(audit[2].bank, 'GAME_GRADE');
    assert.equal(audit[2].x, 168); // 240 - 2 - 70 = 168
    assert.equal(audit[2].y, 2);

    // Canvas ops check: white fillRect
    const fill = ops.find((o) => o[0] === 'fillRect');
    assert.ok(fill, 'white fillRect must be present');
    assert.equal(fill[5], '#ffffff', 'fillRect must be white');
  }

  // After 71 frames, GameInfo_Finalize @ 0x40448 zeroes the MainFrame counter and transitions
  assert.equal(boot.mainFrameNo(), 0, 'GameInfo_Finalize zeroes the counter');
  assert.notEqual(boot.splashPhase(), 'gameinfo', 'phase must exit gameinfo after 71 frames');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-cash-touch-purchase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-cash-touch-purchase", async () => {
/** S07-13: Purchase rows can be selected and activated by touch.
 *
 * Native evidence:
 * - CashMain_checkTouchPoint @ 0x6f4f8:
 *   Acts 15001..15005 map to rows 0..4 (row = act - 15001).
 *   If curSel == row: dispatches key -5 (OK) @ 0x6f57c.
 *   If curSel != row: updates curSel to row, resets CMEFF slots to 16/14 @ 0x6f558..0x6f570.
 * - CashMain_OnMsgOpen @ 0x6fbe4 installs td/T_D_MM page 32 (zone [17, 220) x [177, 198) for act 15002).
 */


function getLayouts() {
  const file = new URL('../public/assets3/shell-records.json', __TESTS_URL);
  return loadTouchLayouts(JSON.parse(fs.readFileSync(file, 'utf8')));
}

test('S07-13: cashMainCheckTouchByAct selects different row and activates selected row', () => {
  const st = createCashMain();
  openCashMain(st, true);
  assert.equal(st.menu.curSel, 0, 'initial row must be 0');

  // 1. Touching row 1 (act 15002) moves selection from row 0 to row 1
  const r1 = cashMainCheckTouchByAct(st, 15002);
  assert.equal(r1.outcome, 'move', 'touching unselected row must move selection');
  assert.equal(r1.row, 1);
  assert.equal(st.menu.curSel, 1, 'curSel must update to 1');
  assert.deepEqual([st.cm[0].action, st.cm[1].action], [0x10, 0xe], 'CMEFF must reset to 16/14');

  // 2. Touching row 1 again (now selected) activates it (key -5)
  const r2 = cashMainCheckTouchByAct(st, 15002);
  assert.equal(r2.outcome, 'activate', 'touching selected row must activate');
  assert.equal(r2.row, 1);
  assert.equal(r2.key, -5);

  // 3. Act 15000 cancels
  const c = cashMainCheckTouchByAct(st, 15000);
  assert.equal(c.outcome, 'cancel');
  assert.equal(c.key, -16);
});

test('S07-13: Front adapter handles live touch selection and activation on cash surface', () => {
  const layouts = getLayouts();
  const events = [];
  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x11);
  const front = createRoP3FrontAdapter({
    canvas: { dataset: {} },
    session: {
      frontPaper: () => paper,
      frontAudio: () => {},
      frontExit: (to) => events.push(`exit:${to}`),
      frontCashBank: () => ({ cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0], itemSlots: [0, 0, 0, 0, 0] }),
    },
    touch: () => layouts,
  });

  front.mount();
  front.open('cash', 0);

  // In page 32, row 1 zone is [17, 220) x [177, 198), act 15002.
  // Tap (120, 185) lands in row 1; MainFrame_PointPress queues touch-pending,
  // and CashMain_Render's tail (frame().consume()) runs CashMain_checkTouchPoint.
  assert.equal(front.handlePointer(120, 185), 'touch-pending');
  const tap1 = front.frame().consume();
  assert.equal(tap1, 'move', 'first tap on row 1 must move selection');

  // Second tap at same row: activates row 1
  assert.equal(front.handlePointer(120, 185), 'touch-pending');
  const tap2 = front.frame().consume();
  assert.notEqual(tap2, 'none', 'second tap on row 1 must activate');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-collection-char-switch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-collection-char-switch", async () => {
/** S07-22: Collection selects alternate character portrait from wrong save switch.
 *
 * Native evidence:
 * - CharMenu_loadSprite @ 0x33350:
 *   0x3335c..0x3337c calls GameData_getSwitchChar(10) @0x4c92c, and substitutes
 *   sprite 10 for selected character 4 only if this current-run switch is nonzero.
 * - GameData_loadKGameData @ 0x4dcb8:
 *   restores persistent list-up bytes from KG offset 0x15, but does NOT restore
 *   the current-run _switchChar array (cleared by initDGameData @0x4dae8).
 *
 * ORIGINAL-BUG P3-S07-22: CharMenu_loadSprite reads current-run switch 10 instead of persistent list-up switch 10.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.dataset = {};
    this.context2d = new FakeContext(this);
  }
  getContext() { return this.context2d; }
  fire(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {}, target: null,
    });
  }
}

const RAF_QUEUE = [];
let rafNow = 0;

globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const canvas = new FakeCanvas();
const body = new FakeElement('body');
const elements = new Map();
const docListeners = new Map();
const doc = {
  addEventListener(kind, fn) { if (!docListeners.has(kind)) docListeners.set(kind, []); docListeners.get(kind).push(fn); },
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
  dispatch(kind, event = {}) { for (const fn of [...(docListeners.get(kind) ?? [])]) fn(event); },
  getElementById(id) {
    if (id === 'game') return canvas;
    if (id === 'body') return body;
    if (!elements.has(id)) {
      const hit = ALL_ELEMENTS.find((el) => el.id === id);
      if (hit) elements.set(id, hit);
      else { const created = new FakeElement(id); ALL_ELEMENTS.push(created); elements.set(id, created); }
    }
    return elements.get(id);
  },
  createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
  createTextNode: (text) => ({ text, parentNode: null }),
  hidden: false,
  body,
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
  activeElement: null,
};
const store = new Map();

// Seed a saved run with listUpChar 10 = 1 (discovery ON), but swChar 10 = 0 (current run OFF)
{
  const kgBytes = new Uint8Array(202);
  // listUpCharBytes: 4 bytes at offset 0x15.
  // Unlock characters 0..9 and alternate character 10 (each 2-bit value = 1)
  kgBytes[0x15] = 0x55; // chars 0..3
  kgBytes[0x16] = 0x55; // chars 4..7
  kgBytes[0x17] = 0x55; // chars 8..11 (includes 10)
  // Reveal hero character 4 portrait (showCharBytes at offset 0xAF, idx 2 for char 4)
  kgBytes[0xaf + 2] = 1;
  const dgBytes = new Uint8Array(1099); // swCharBytes all 0 -> switchChar(10) = 0
  const itBytes = new Uint8Array(32);
  const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  store.set('roomofprey3.save.run', JSON.stringify({
    format: 'roomofprey3-native-save-v1',
    savedAtMs: Date.now(),
    kg_h: toHex(kgBytes),
    dg_u: toHex(dgBytes),
    it_e: toHex(itBytes),
  }));
}

globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=14");
await bootPack3();

const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/render/mainmenu.js");

test('S07-22: Collection character 4 selects SPR_CH_04 when current-run switch 10 is 0', async () => {
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');

  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // Skip title motion to menu
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  assert.equal(canvas.dataset.rop3TitlePhase, 'menu', 'main menu active');

  // Open Start Menu (row 0)
  const r0 = ROP3_MAINMENU_ROWS[0].rect;
  const cx0 = Math.round(r0.x + r0.w / 2);
  const cy0 = Math.round(r0.y + r0.h / 2);
  await tap(cx0, cy0);
  await tap(cx0, cy0);

  await driveUntil(() => canvas.dataset.rop3StartReady === '1', 300, 'start menu ready');

  // Row 2 in Start Menu is Collection (CollMain)
  // Tap row 2 to open Collection
  // With an existing save, StartMenu opens with Continue (row 1) selected.
  // Press ArrowDown once to select Collection (row 2).
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'main', 'collection hub opened');

  // Select row 0 (CharMenu)
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'CharMenu', 'CharMenu opened');

  // Move cursor to character 4 using ArrowDown (CharMenu_KeyPressed -> MenuFrame_keyUpDownRow)
  for (let i = 0; i < 4; i += 1) {
    doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
    doc.dispatch('keyup', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2);
  }
  assert.equal(canvas.dataset.rop3CollectionAct, 'CharMenu:cursor:4', 'cursor at character 4');

  await flushFrames(5);

  // In app.js, rop3CollCharSprite(4) is passed to paintCollectionFrame as charSprite: { spr, img }
  // When sw10 is 0 (native CharMenu_loadSprite @ 0x33350 reads GameData_getSwitchChar(10) == 0):
  // charSprite.spr must be 4 (SPR_CH_04), NOT 10 (SPR_CH_10)!
  assert.equal(canvas.dataset.rop3CollectionCharSprite, '4:4',
    `character 4 must select spr 4 (SPR_CH_04) when current run switch 10 is 0, got: ${canvas.dataset.rop3CollectionCharSprite}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-confirm-toggle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-confirm-toggle", async () => {
/** S07-10: Repeated left or right toggles the start confirmation answer.
 *
 * Native evidence:
 * - MainMenu_KeyYesNoLR @ 0x6f4a0:
 *   Keys -4, -3, 0x34, 0x36 all branch to 0x6f4d0;
 *   ldrb r2, [r3] / cmp r2, #0 / movne r2, #0 / moveq r2, #1 / strb r2, [r3]
 *   unconditionally toggles _isYesNoLSel on every accepted key, then calls
 *   MenuFrame_changeCMCursorEff(0, 0) at 0x6f4ec to restart the CMEFF cursor animation.
 */


test('S07-10: keyYesNo toggles selection on repeated same-direction key', () => {
  const yn1 = createYesNo({ isYesNoLSel: 1 }); // initial 1 (Yes)

  // First LEFT (-4): flips 1 -> 0 (No)
  const r1 = keyYesNo(yn1, -4);
  assert.equal(r1.state.isYesNoLSel, 0, 'first Left key must toggle 1 -> 0');

  // Second LEFT (-4): flips 0 -> 1 (Yes)
  const r2 = keyYesNo(r1.state, -4);
  assert.equal(r2.state.isYesNoLSel, 1, 'second consecutive Left key must toggle 0 -> 1');

  // Consecutive RIGHT keys also toggle
  const r3 = keyYesNo(r2.state, 0x36);
  assert.equal(r3.state.isYesNoLSel, 0, 'first Right key must toggle 1 -> 0');
  const r4 = keyYesNo(r3.state, 0x36);
  assert.equal(r4.state.isYesNoLSel, 1, 'second consecutive Right key must toggle 0 -> 1');
});

test('S07-10: Title adapter handles repeated left/right key with toggle and cursor reset', () => {
  let movedCount = 0;
  const titleNative = {
    paint: () => 'title',
    key: () => 'menu',
    openStart: () => {},
    startMoved: () => { movedCount += 1; },
    paintStart: () => ({ audit: [] }),
    paintMenu: () => ({ audit: [] }),
    paintConfirm: () => ({ audit: [] }),
  };

  const title = createRoP3TitleAdapter({
    canvas: { dataset: {} },
    session: {
      titleOnPhase: () => {},
      titleHasSave: () => true,
      titleActivate: () => true,
    },
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  title.mount();
  title.openMainMenu();
  title.handleKey('OK'); // start menu
  title.handleKey('OK'); // continue confirm (initial isYesNoLSel = 1)

  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');

  // Press Left once: must toggle selection and call startMoved
  const m1 = title.handleKey('left');
  assert.equal(m1, 'move', 'left key must report move');
  assert.equal(movedCount, 1, 'startMoved must be called on first left key');

  // Press Left a second time: must toggle again
  const m2 = title.handleKey('left');
  assert.equal(m2, 'move', 'second left key must report move');
  assert.equal(movedCount, 2, 'startMoved must be called on second left key');

  // Confirm OK: after 2 left presses from initial 1 (Yes), selection is 1 (Yes -> 0 -> 1)
  const verdict = title.handleKey('OK');
  assert.match(verdict, /yes$/, 'after two left presses, answer must be Yes (1)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-confirm-touch-pages.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-confirm-touch-pages", async () => {
/** S07-09: Start confirmations use page 5/6/8 layouts instead of unused page 0.
 *
 * Native evidence:
 * - RestartMenu_OnMsgOpen @ 0x8c57c selects page 5 (Restart confirmation).
 * - ContinueMenu_OnMsgOpen @ 0x8c458 selects page 8 (Continue confirmation).
 * - GameInit_OnMsgOpen @ 0x8c3dc selects page 8 (Initialize confirmation).
 * - RestartQ_OnMsgOpen @ 0x8c50c selects page 6 (RestartQ confirmation).
 * - StartMenuCommon_checkTouchPoint @ 0x8c268:
 *   handles 15000 as cancel (-16), 15001 as Yes (side 0), 15002 as No (side 1).
 */


function getLayouts() {
  const file = new URL('../public/assets3/shell-records.json', __TESTS_URL);
  return loadTouchLayouts(JSON.parse(fs.readFileSync(file, 'utf8')));
}

test('S07-09: yesNoSideFromTap handles pages 5, 6, 8 with act 15000 cancel and 15001/15002 yes/no', () => {
  const layouts = getLayouts();
  const td = layouts['td/T_D_MM'];
  assert.ok(td, 'td/T_D_MM must exist');

  const p5 = td.pages[5];
  const p6 = td.pages[6];
  const p8 = td.pages[8];

  // Act 15000 upper-right cancellation zone at (220, 110)
  assert.equal(yesNoSideFromTap(p5, 220, 110), 'cancel', 'page 5 at (220,110) must hit cancel zone');
  assert.equal(yesNoSideFromTap(p6, 220, 110), 'cancel', 'page 6 at (220,110) must hit cancel zone');
  assert.equal(yesNoSideFromTap(p8, 220, 110), 'cancel', 'page 8 at (220,110) must hit cancel zone');

  // RestartQ (page 6) Yes zone at (60, 260) - within [40, 99) x [254, 287)
  assert.equal(yesNoSideFromTap(p6, 60, 260), 0, 'page 6 at (60,260) must hit Yes (side 0)');
  assert.equal(yesNoSideFromTap(p6, 160, 260), 1, 'page 6 at (160,260) must hit No (side 1)');

  // Legacy page 0 has NO cancel zone at (220, 110) and misses (60, 260)
  const p0 = td.pages[0];
  assert.equal(yesNoSideFromTap(p0, 220, 110), -1, 'page 0 misses (220,110)');
  assert.equal(yesNoSideFromTap(p0, 60, 260), -1, 'page 0 misses (60,260)');
});

test('S07-09: Title adapter confirmation pointer uses pages 5, 6, 8 by confirm kind', () => {
  const layouts = getLayouts();
  const title = createRoP3TitleAdapter({
    canvas: { dataset: {} },
    session: {
      titleOnPhase: () => {},
      titleHasSave: () => true,
    },
    touch: () => layouts,
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  title.mount();
  title.openMainMenu();
  title.handleKey('OK'); // start menu
  title.handleKey('OK'); // continue confirm (page 8)

  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');
  assert.equal(title.status().confirmKind, 'continue', 'confirm kind must be continue');

  // Tap upper-right cancel zone (220, 110) on Continue confirm (page 8)
  // S07-R2-01: handlePointer latches to render tail, paint() consumes it
  const cancelRes = title.handlePointer(220, 110);
  assert.equal(cancelRes, 'touch-pending', 'tapping cancel zone on Continue confirm latches touch');
  title.paint();
  assert.equal(title.status().phase, 'start', 'render tail consumes touch and returns to start menu');

  // Open RestartQ confirm:
  // Navigate start menu: curSel 0 is restart (New Game)
  title.handleKey('up'); // curSel 1 -> 0 (New Game / Restart)
  title.handleKey('OK'); // opens restart confirm
  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');
  assert.equal(title.status().confirmKind, 'restart', 'confirm kind must be restart');

  // Restart confirm uses page 5: tap cancel zone (220, 110)
  const restartCancel = title.handlePointer(220, 110);
  assert.equal(restartCancel, 'touch-pending', 'tapping cancel zone on Restart confirm latches touch');
  title.paint();
  assert.equal(title.status().phase, 'start', 'render tail consumes touch and returns to start');

  // Now open restart confirm again, choose Yes to advance to RestartQ
  title.handleKey('OK'); // opens restart confirm
  title.handleKey('left'); // select Yes
  title.handleKey('OK'); // resolve Yes -> advances to restartQ
  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');
  assert.equal(title.status().confirmKind, 'restartQ', 'confirm kind must be restartQ');

  // Tap (60, 260) on RestartQ confirm (page 6 Yes zone)
  const qYes = title.handlePointer(60, 260);
  assert.notEqual(qYes, 'none', 'tapping (60,260) on RestartQ must hit Yes, not be dropped as none');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-keyword-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-keyword-hold", async () => {
/** S07-20: Collection keyword grid drops native key latch and repeat cadence.
 *
 * Native evidence:
 * - KeywordMenu_KeyPressed @ 0x6b958:
 *   0x6b974..0x6b98c accepts a key only while _iKeyCode == -9999;
 *   0x6b994..0x6b9a8 stores the key and 64-bit press time;
 *   first movement calls KeywordMenu_pressUDLRKey.
 * - KeywordMenu_KeyProc @ 0x6cdfc:
 *   0x6cfb0..0x6d060 repeats the latched direction only after elapsed > 500 ms,
 *   once each 50 ms frame; KeywordMenu_KeyReleased 0x6b7ec clears both latch and clock.
 */

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.dataset = {};
    this.context2d = new FakeContext(this);
  }
  getContext() { return this.context2d; }
  fire(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {}, target: null,
    });
  }
}

const RAF_QUEUE = [];
let rafNow = 0;
let fakeNow = 100;
performance.now = () => fakeNow;
Date.now = () => fakeNow;

globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const canvas = new FakeCanvas();
const body = new FakeElement('body');
const elements = new Map();
const docListeners = new Map();
const doc = {
  addEventListener(kind, fn) { if (!docListeners.has(kind)) docListeners.set(kind, []); docListeners.get(kind).push(fn); },
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
  dispatch(kind, event = {}) { for (const fn of [...(docListeners.get(kind) ?? [])]) fn(event); },
  getElementById(id) {
    if (id === 'game') return canvas;
    if (id === 'body') return body;
    if (!elements.has(id)) {
      const hit = ALL_ELEMENTS.find((el) => el.id === id);
      if (hit) elements.set(id, hit);
      else { const created = new FakeElement(id); ALL_ELEMENTS.push(created); elements.set(id, created); }
    }
    return elements.get(id);
  },
  createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
  createTextNode: (text) => ({ text, parentNode: null }),
  hidden: false,
  body,
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
  activeElement: null,
};
const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    fakeNow += 50; // [S18-02] MC_knlCurrentTime / timerLoop advance with the frame
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(5); // let the serialized timerCB paint settle before the next frame (S18-01)
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=17");
await bootPack3();

const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/render/mainmenu.js");

test('S07-20: Collection keyword grid enforces native key latch and repeat cadence', async () => {
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');

  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // Skip title motion to menu
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  assert.equal(canvas.dataset.rop3TitlePhase, 'menu', 'main menu active');

  // Open Start Menu (row 0 in main menu)
  const r0 = ROP3_MAINMENU_ROWS[0].rect;
  const cx0 = Math.round(r0.x + r0.w / 2);
  const cy0 = Math.round(r0.y + r0.h / 2);
  await tap(cx0, cy0);
  await tap(cx0, cy0);

  await driveUntil(() => canvas.dataset.rop3StartReady === '1', 300, 'start menu ready');

  // Navigate to Collection (row 2 in Start Menu, starts at row 0 without save)
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'main', 'collection hub opened');

  // Navigate to KeywordMenu (row 1 in Collection hub)
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'KeywordMenu', 'KeywordMenu opened');

  const getCursor = () => {
    const act = canvas.dataset.rop3CollectionAct ?? '';
    const m = act.match(/KeywordMenu:cursor:(\d+)/);
    return m ? Number(m[1]) : 0;
  };

  assert.equal(getCursor(), 0, 'initial cursor at 0');

  // [S18-02] Keep the wall clock monotonic: the timerLoop deadline lives in
  // this domain, so the scenario offsets from the current mounted time.
  const holdBase = fakeNow;

  // 1. Right at 100 ms: moves 0 -> 1
  fakeNow = holdBase + 100;
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(getCursor(), 1, 'Right at 100 ms moves cursor 0 -> 1');

  // 2. Second keydown at 150 ms: must be ignored while latched
  fakeNow = holdBase + 150;
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(getCursor(), 1, 'second keydown at 150 ms while held must be ignored (actual: 1)');

  // flushFrames advances the [S18-02] wall clock by 50 ms; frameAt lands the
  // frame on the exact native wall time the repeat rule is measured at.
  const frameAt = async (t) => { fakeNow = t - 50; await flushFrames(1); };

  // 3. Holding: elapsed = 500 ms (at 600 ms): <= 500 ms, so no repeat yet
  await frameAt(holdBase + 600);
  assert.equal(getCursor(), 1, 'holding at 600 ms (elapsed 500 ms) must not repeat yet');

  // 4. Holding: the next 50 ms native timer frame (651 ms, elapsed 551 >
  //    500 ms) repeats once: 1 -> 2. [S18-02] timer callbacks are 50 ms
  //    apart, so there is no 601 ms callback to observe the 501 ms edge.
  await frameAt(holdBase + 651);
  assert.equal(getCursor(), 2, 'holding at 651 ms (> 500 ms) must repeat 1 -> 2');

  // 5. Holding: next 50 ms frame (at 701 ms): repeats again: 2 -> 3
  await frameAt(holdBase + 701);
  assert.equal(getCursor(), 3, 'holding at 701 ms (next frame) must repeat 2 -> 3');

  // 6. Release (keyup) at 750 ms: clears latch
  fakeNow = holdBase + 750;
  doc.dispatch('keyup', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });

  // 7. Next frame at 800 ms: no repeat after release
  await frameAt(holdBase + 800);
  assert.equal(getCursor(), 3, 'after release at 700 ms, cursor stays at 3 at 750 ms');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-mainmenu-bgm-restart.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-mainmenu-bgm-restart", async () => {
/** S07-11: Title-to-main-menu transition restarts BGM 0 instead of coalescing.
 *
 * Native evidence:
 * - MainMenu_OnMsgOpen @ 0x712e0: full open (r0 == 1) calls SM_loadBgSoundClip(0) at 0x71304.
 * - LoadBGMSound @ 0x8a6ec: MC_mdaClipCreate @ 0x8a748 allocates a fresh clip without same-ID check.
 * - LoadFrame_Finalize @ 0x6d7e0: calls MainMenu_OnMsgOpen(1) at 0x6d85c, then SM_PlayBg(1) at 0x6d864.
 */


test('S07-11: advanceRoP3Audio restarts BGM 0 when entering main menu while title BGM 0 is playing', () => {
  const titleState = advanceRoP3Audio(initialRoP3AudioState(), { type: 'title', phase: 'enter' });
  assert.equal(titleState.state.playingBgmIdx, 0, 'title must be playing track 0');

  // Main menu open from active title playback
  const menuStep = advanceRoP3Audio(titleState.state, { type: 'menu', menu: 'main', phase: 'open' });

  // Native LoadFrame_Finalize + MainMenu_OnMsgOpen(1) allocates a fresh clip 0 and starts it:
  // it must NOT coalesce into an empty intent list.
  const playIntent = menuStep.intents.find((i) => i.play === 'bgm');
  assert.ok(playIntent, 'main menu open must produce a play intent for BGM 0 even when title BGM 0 was active');
  assert.equal(playIntent.id, 0);
  assert.equal(playIntent.loop, 1);
});

test('S07-11: Audio adapter creates a fresh player when entering main menu from title', () => {
  const createdPlayers = [];
  function createPlayer(src) {
    const p = {
      src,
      loop: false,
      playCalls: 0,
      pauseCalls: 0,
      play() {
        this.playCalls += 1;
        return Promise.resolve();
      },
      pause() {
        this.pauseCalls += 1;
      },
    };
    createdPlayers.push(p);
    return p;
  }

  const audio = createRoP3AudioAdapter({ createPlayer });
  audio.mount();
  const baseCount = createdPlayers.length;

  // 1. Title enter plays BGM 0
  audio.handle({ type: 'title', phase: 'enter' });
  assert.equal(createdPlayers.length, baseCount + 1, 'title enter must create a BGM player');
  assert.equal(createdPlayers[baseCount].playCalls, 1);

  // 2. Main menu open must restart BGM 0 (fresh clip)
  audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.ok(createdPlayers.length >= baseCount + 2, 'main menu open must create a fresh player rather than keeping the title BGM player untouched');
  assert.equal(createdPlayers[baseCount + 1].playCalls, 1, 'new player must be played');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-01-menu-touch-slot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-01-menu-touch-slot", async () => {
/**
 * S07-R2-01: Main/start/confirmation/quit menu taps bypass the native render-tail input slot
 *
 * Native references:
 *   MainFrame_setTouchPoint @0x6e0f4: 0x6e118..0x6e130 retains first point while pointX > 0.
 *   MainFrame_PointPress @0x6e464: stuOnEvent @0x8fc5c before installed PointPress handler.
 *   MainMenu_Render @0x70c4c: tail 0x70edc..0x70efc calls MainMenu_checkTouchPoint @0x70bf0.
 *   StartMenu_Render @0x8ebb8: 0x8ebd8 returns unless paper motion == 0x11; touch tail at 0x8ed54..0x8ed68.
 *   StartMenu_RenderCommon @0x8e9e0: gate @0x8ea00, tail @0x8eae8 branches to StartMenuCommon_checkTouchPoint.
 *   QuitMenu_Render @0x6f8fc: tail @0x6fad8 branches to checkTouchPoint @0x6faec.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SHELL = path.join(ROOT, 'public', 'assets3', 'shell-records.json');
const shell = JSON.parse(fs.readFileSync(SHELL, 'utf8'));
const layouts = loadTouchLayouts(shell);
const texts = loadShellTexts(shell);

test('S07-R2-01: Two taps between main menu frames move row 0 to row 1 once; Help is not opened', async () => {
  const targets = [];
  let currentSel = 0;
  let paintedCount = 0;

  const titleNative = {
    paint: () => {},
    key: () => {},
    paintMenu: (curSel) => {
      paintedCount += 1;
      currentSel = curSel;
      return { painted: true };
    },
    resetMenu: () => {},
  };

  const adapter = createRoP3TitleAdapter({
    publish: () => {},
    content: () => ({ textBanks: texts.banks }),
    touch: () => layouts,
    titleNative,
    session: {
      titleActivate: (target) => { targets.push(target); },
      titleOnPhase: () => {},
      titleHasSave: () => false,
      titleTouchSfx: () => {},
    },
  });

  adapter.mount();
  adapter.openMainMenu();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().menuSel, 0);

  // In td/T_D_MM page 3, row 1 (Help) is at (120, 180)
  // Two complete taps before next paint frame
  adapter.handlePointer(120, 180);
  adapter.handlePointer(120, 180);

  // Before the frame is painted, cursor should NOT have moved yet
  assert.equal(adapter.status().menuSel, 0, 'selection should not move before render');
  assert.deepEqual(targets, [], 'help must not be activated before render');

  // Next frame renders
  await adapter.tick();

  // Tail consumes the one stored point: row 0 -> row 1 once
  assert.equal(adapter.status().menuSel, 1, 'first frame tail moves to row 1');
  assert.deepEqual(targets, [], 'Help must not be opened by second tap');
  assert.equal(adapter.status().phase, 'menu');
});

test('S07-R2-01: Tap during opening StartMenu paper motion 15 survives and selects Continue at motion 17', async () => {
  const targets = [];
  let paperMot = 15; // opening paper motion

  const titleNative = {
    paint: () => {},
    key: () => {},
    paintStart: (curSel, mainSel, labels) => ({ painted: true, curSel }),
    openStart: () => {},
    startMoved: () => {},
    startReady: () => paperMot === 17,
  };

  const adapter = createRoP3TitleAdapter({
    publish: () => {},
    content: () => ({ textBanks: texts.banks }),
    touch: () => layouts,
    titleNative,
    session: {
      titleActivate: (target) => { targets.push(target); },
      titleOnPhase: () => {},
      titleHasSave: () => false, // no save -> opens on row 0 (New Game)
      titleTouchSfx: () => {},
    },
  });

  adapter.mount();
  adapter.openMainMenu();
  // Open start menu
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().startSel, 0);

  // Now simulate paper opening at motion 15: startReady() returns false
  assert.equal(titleNative.startReady(), false);

  // Tap at (120, 201) in td/T_D_MM page 4 targets row 1 (Continue)
  const verdict = adapter.handlePointer(120, 201);
  assert.equal(verdict, 'touch-pending', 'retains touch-pending while paper opening');

  // Render while paper is still moving
  await adapter.tick();
  assert.equal(adapter.status().startSel, 0, 'selection remains 0 while paper moving');

  // Paper settles to 17
  paperMot = 17;
  assert.equal(titleNative.startReady(), true);

  // Next frame renders with paper settled
  await adapter.tick();

  // Retained tap must now be consumed at the render tail
  assert.equal(adapter.status().startSel, 1, 'retained tap selects Continue at motion 17');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
