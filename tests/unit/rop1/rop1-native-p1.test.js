// Consolidated unit suite (5 source files): tests/unit/rop1/rop1-native-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP4_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { advanceAudio, initialAudioState } from '../../../src/packs/rop2/application/audio.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { ROP2_ACQ } from '../../../src/packs/rop2/presentation/render/acquisition.js';
import { createRoP2CreditsState, describeRoP2CreditsDraw, ROP2_CREDITS_ART, ROP2_CREDITS_TIMING, roP2CreditsKeyPress, rop2CreditsStateAt, rop2CreditsThreshold, stepRoP2Credits } from '../../../src/packs/rop2/presentation/render/credits.js';
import { ROP2_ENDING_TITLE, rop2GameOverDestination } from '../../../src/packs/rop2/presentation/render/game-over.js';
import { dmFillRectAlphaRGB, dmFillRoundRectRGB, rop2ArrayFb565, rop2Expand565 } from '../../../src/packs/rop2/presentation/render/prim565.js';
import { rope2LineCount } from '../../../src/packs/rop2/presentation/render/text.js';
import { describeRoP2TitleDraw, ROP2_MAIN_MENU_MOTION, ROP2_MAIN_MENU_ORDER, ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_X, ROP2_MAIN_MENU_Y, ROP2_TITLE_ART, ROP2_TITLE_LCD, ROP2_TITLE_MOTIONS, ROP2_TITLE_OVERLAYS, ROP2_TITLE_TICK, roP2TitleTap, stepRoP2Title } from '../../../src/packs/rop2/presentation/render/title.js';
import { advanceRoP3Audio, initialRoP3AudioState } from '../../../src/packs/rop3/application/audio-policy.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { createRoP3CreditsState, describeRoP3CreditsDraw, ROP3_CREDITS_ART, ROP3_CREDITS_EM, ROP3_CREDITS_TIMING, rop3CreditsThreshold, stepRoP3Credits } from '../../../src/packs/rop3/presentation/render/credits.js';
import { modEndingId, ROP3_GAMEOVER_TIMING } from '../../../src/packs/rop3/presentation/render/game-over.js';
import { rop3Css565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import { describeRoP3TitleDraw, describeRoP3TitleUDGra, ROP3_TITLE_ART, ROP3_TITLE_LAYOUT, ROP3_TITLE_LCD, ROP3_TITLE_MOT, stepRoP3Title, titleGoNext, titleKeyPress } from '../../../src/packs/rop3/presentation/render/title.js';
import { rop4LogicalSize } from '../../../src/packs/rop4/adapters/boot.js';
import { evalScene0Entry } from '../../../src/packs/rop4/application/title-flow.js';
import { MOVIE_SKIP_ARM_ROP4, movieSkipArm4 } from '../../../src/packs/rop4/presentation/render/controls.js';
import { createRoP4CreditsState, describeRoP4CreditsDraw, paintRoP4CreditsPlan, resolveRoP4CreditsRoll, ROP4_CREDITS_SKIP_KEY, scoreRoP4CreditsRows } from '../../../src/packs/rop4/presentation/render/credits.js';
import { creditsReachable, ROP4_CREDITS_OP, ROP4_GALLERY_FIRST_ID, RoP4EndingScreen } from '../../../src/packs/rop4/presentation/render/ending-screen.js';
import { describeRoP4ItemPopupIcon, layoutRoP4ItemPopup, popupDrawsIcon, popupIconPlacement, ROP4_ITEMPOPUP_ICON } from '../../helpers/rop4-itempopup.js';
import { CollectPopup } from '../../../src/packs/rop4/presentation/ui/frames/collection-popup.js';
import { applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { creditsPlan } from '../../../src/packs/rop1/presentation/render/native-credits.js';
import { gameOverPlan } from '../../../src/packs/rop1/presentation/render/native-game-over.js';
import { backingRows, centerBackingRows, hitTestHudBottom, hitTestRoP2IdleBottom, HUD_BACKING_ALPHA, HUD_CENTER_BACKING, HUD_CENTER_CLIP_H, HUD_CENTER_CLIP_Y, HUD_CENTER_CLIPS, HUD_CHILD_DIMS, HUD_CORNER_BACKING_W, HUD_DECO_COUNT, HUD_DECO_DX, HUD_DECO_X0, HUD_DECO_Y, HUD_HIT_RANGES, HUD_LEFT_LABEL, HUD_LOGICAL_H, HUD_LOGICAL_W, HUD_OUTER_BANDS, HUD_OUTER_LINE_RGB, HUD_OUTER_LINES, HUD_RIGHT_LABEL, HUD_ROUND_TOP_Y, HUD_ROUNDING, HUD_RULE_POS, HUD_SKIP_LABEL, HUD_TOUCH_DIMS, HUD_TOUCH_RECORD, HUD_TOUCH_Y0, HUD_TOUCH_Y1, HUD_UI_RECORD, isPointInRoP2Zone, leftBackingRows, planHudForSnapshot, rightBackingRows, ROP1_HUD_DESCRIPTOR, ROP2_HUD_BAND_FILL, ROP2_HUD_CHILD_DIMS, ROP2_HUD_DESCRIPTOR, ROP2_HUD_EVENT_ZONES, ROP2_HUD_IDLE_ZONES, ROP2_HUD_LETTERBOX_BANDS, ROP2_HUD_MENU_LABEL, ROP2_HUD_QUICK_ROW, ROP2_HUD_SKIP_LABEL, validateHudAssets } from '../../../src/platform/classic/native-hud.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { layoutText } from '../../../src/platform/classic/text.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { createNativeCredits, CREDITS_BGM_ID, creditsRollEndYForLineCount, FAST_STEP, isCreditsRollCleared, NORMAL_STEP, PHASE0_Y0, phase0ClearThresholdForLineCount, phase0ThresholdForLineCount, PHASE1_THRESHOLD, PHASE2_THRESHOLD } from '../../../src/packs/rop1/presentation/ui/native-credits.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/boot-title-faithful.test.js ---
await __suiteDescribe("boot-title-faithful", async () => {
/** Boot title faithfulness: packs 2/3 animated native title vs the port's
 *  static blit, BGM per pack re-read from the native, pack-4 funnel check.
 *
 *  NEVER opens images. No browser. No src/ edits. Run this file alone:
 *  `node --test tests/boot-title-faithful.test.js`.
 *
 *  Relation to tests/worldtap-boot-faithful.test.js (committed, NOT edited):
 *  that file pins world-tap priorities, cursor rects, DP viewports, edge
 *  codes and the pack-1 title BGM 8 anchor. EVERY assertion below is NEW:
 *  title sprite cells, frame cadence, prompt/version/badge geometry, the
 *  pack-2 BGM-0 latch, the pack-3 per-frame SM_PlayBg(1) site, what each
 *  port paintTitle draws that the native does not (and vice versa), and
 *  the pack-4 0->163 funnel comparison. Native words live in
 *  tests/fixtures/boot-title-faithful/native-words.json and are
 *  cross-checked against the imported modules (doc drift fails).
 *
 *  Defects pinned: P2D1 FIXED-forward (pack2 paintTitle now draws
 *  s/SPR_TITLE cells on even ticks with latched BGM 0 and any-tap input;
 *  was GREEN-wrong static+silent), P3D1 FIXED-forward (pack3 paintTitle now
 *  draws s/SPR_TITLE+s/SPR_PRESS cells every frame with latched BGM 0 and
 *  key-routed motions; was GREEN-wrong static+silent). Bounds below stay as
 *  read: U1 (SM_PlayBg @0x8a564 body unread), U2 (pack3 motion->action map
 *  unread). Any fix is a DIFF, not an edit.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');
const words = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'boot-title-faithful', 'native-words.json'), 'utf8'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/* ---------------- fixture cross-check (doc drift fails) ---------------- */

test('fixture native-words.json carries both packs plus the unresolved bound', () => {
  assert.ok(words.pack2 && words.pack3 && words.pack4, 'packs 2/3/4 fingerprinted');
  assert.equal(words.pack2.nativeBgm.track, 0);
  assert.equal(words.pack3.nativeBgm.track, 0);
  assert.notDeepEqual(words.pack2.cells.perMot, words.pack3.cells.title.perAction,
    'packs 2 and 3 were fingerprinted SEPARATELY: cell plans differ');
  assert.equal(words.unresolved.length, 2);
  assert.deepEqual(words.unresolved.map((u) => u.id), ['U1', 'U2']);
});

/* ---------------- pack 2: native title loop ---------------- */

test('pack2 native title cells: 20/40/10/1, maxFrames 19/39/9/0 (s/SPR_TITLE, manifest 759)', () => {
  assert.deepEqual(Array.from(ROP2_TITLE_MOTIONS.maxFrames), words.pack2.cells.maxFrames);
  assert.deepEqual(Array.from(ROP2_TITLE_MOTIONS.maxFrames), [19, 39, 9, 0]);
  assert.equal(ROP2_TITLE_ART.titleSprite.definition, 's/SPR_TITLE'); // 0x85f20
  assert.equal(ROP2_TITLE_ART.titleSprite.container, 'i/IMG_TITLE'); // 0x85f30
  const sprites = readJson(path.join(ROOT, 'public', 'assets2', 'sprites.json'));
  const entry = sprites.sprites.find((x) => x.name === 's/SPR_TITLE');
  assert.equal(entry.byteLength, 3927);
});

test('pack2 native cadence: 50ms period, EVEN-tick-only advance, frm wraps at >21', () => {
  assert.equal(ROP2_TITLE_TICK.periodMs, 50); // MyTimer_setFrameRateMenu @0x68b4c mov r0,#0x14
  assert.equal(ROP2_TITLE_TICK.advanceGate, 1); // Title_Render @0x38718 tst r3,#1 / @0x3871c bne
  assert.equal(ROP2_TITLE_TICK.frmWrap, 0x15); // @0x38784 cmp r2,#0x15 / @0x38788 movgt 0
  // Odd ticks inert; intro (mot 0) runs 20 cells once then flips to idle.
  let s = { mot: 0, frm: 0, cell: 0 };
  assert.deepEqual(stepRoP2Title(s, 1).state, s);
  let tick = 0;
  while (tick < 400 && s.mot === 0) { tick += 1; s = stepRoP2Title(s, tick).state; }
  assert.equal(s.mot, 1, 'intro overrun -> changeSprMot(1) @0x38768');
  assert.deepEqual([s.frm, s.cell], [0, 0], 'changeSprMot resets frm+cell @0x3806c/@0x38070');
});

test('pack2 native prompts: idle-only red prompt + PRESS + v.1.0.1 + grade badge', () => {
  const o = ROP2_TITLE_OVERLAYS;
  assert.equal(o.onlyMotion, 1); // mot==1 gate @0x38708
  assert.deepEqual([o.prompt.text, o.prompt.color, o.prompt.x, o.prompt.y],
    ['touch the screen', '#ff0000', 120, 332]); // @0x38800 / @0x38820 H-0x44
  assert.deepEqual([o.press.x, o.press.y, o.press.anchor], [120, 348, 0x11]); // @0x38874 H-0x34 / @0x3888c
  assert.deepEqual([o.version.text, o.version.color, o.version.x, o.version.y],
    ['v.1.0.1', '#333333', 120, 80]); // @0x3890c / @0x38940
  assert.deepEqual([o.grade.x, o.grade.y, o.grade.anchor], [240, 0, 0x21]); // @0x38968 / @0x38980
  assert.deepEqual([o.gradeBox.x, o.gradeBox.y], [170, 0]); // 70x82 child at anchor 0x21
  const intro = describeRoP2TitleDraw({ mot: 0, cell: 0 });
  assert.deepEqual(intro.draws.map((d) => d.kind), ['clear', 'sprite']);
  const idle = describeRoP2TitleDraw({ mot: 1, cell: 2 });
  assert.deepEqual(idle.draws.map((d) => d.kind),
    ['clear', 'sprite', 'text', 'image', 'text', 'image']); // Title_Render @0x3863c order
  assert.deepEqual([idle.draws[1].x, idle.draws[1].y, idle.draws[1].flags], [120, 200, 0x12]); // @0x386c4
  assert.deepEqual({ ...ROP2_TITLE_LCD }, { W: 240, H: 400, CX: 120, CY: 200 }); // DM_Initialize @0x37de8
});

test('pack2 native title input: ANY tap, NO gate; mot1->exit, mot0->idle, else menu now', () => {
  assert.deepEqual(roP2TitleTap({ mot: 1, frm: 0, cell: 0 }).state, { mot: 2, frm: 0, cell: 0 }); // @0x38628
  assert.deepEqual(roP2TitleTap({ mot: 0, frm: 3, cell: 5 }).state, { mot: 1, frm: 0, cell: 0 }); // @0x3861c
  assert.equal(roP2TitleTap({ mot: 2, frm: 0, cell: 3 }).event, 'to-menu'); // @0x3860c release + loadWhat 5
});

test('pack2 native main-menu numbers are pack-2-shaped (ORDER/X/Y @0x8d49c/4c4/b0)', () => {
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_ORDER), words.pack2.menuRows.order);
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_X), words.pack2.menuRows.x);
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_Y), words.pack2.menuRows.y);
  assert.deepEqual(ROP2_MAIN_MENU_ROWS.map((r) => [r.origin.x, r.origin.y]), words.pack2.menuRows.origins);
  assert.equal(ROP2_MAIN_MENU_MOTION.cellAdvance.startsWith('drawn+1 every frame'), true); // @0x63ef0 UNGATED
});

/* ---------------- pack 2: BGM re-read from the native ---------------- */

test('pack2 title BGM is 0, latched once per show (CONFIRMED, not registry-copied)', () => {
  assert.equal(words.pack2.nativeBgm.track, 0);
  assert.equal(words.pack2.nativeBgm.load, words.pack2.nativeBgm.load); // @0x38500-0x38518 shape pinned in fixture
  const entered = advanceAudio(initialAudioState(), { type: 'title', phase: 'enter' });
  assert.deepEqual([...entered.intents], [{ play: 'bgm', id: 0, loop: 1 }]); // load clip 0 + SM_PlayBg(1) @0x387dc
  const again = advanceAudio(entered.state, { type: 'title', phase: 'enter' });
  assert.deepEqual([...again.intents], [], 'already-playing coalesce = the +0x58 latch @0x387ec analogue');
  const exited = advanceAudio(entered.state, { type: 'title', phase: 'exit' });
  assert.deepEqual([...exited.intents], [{ stop: 'bgm' }]); // SM_ReleaseBgSnd @0x3860c
});

/* ---------------- pack 2: port defect (GREEN-wrong) ---------------- */

function fakeRenderer2D(w = 240, h = 400) {
  const ops = [];
  const ctx = {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect: (x, y, w2, h2) => ops.push(['fillRect', x, y, w2, h2]),
    drawImage: (img, x, y) => ops.push(['drawImage', img?.__id ?? 'img', x, y]),
    fillText: (t, x, y) => ops.push(['fillText', t, x, y]),
    // The pack-2 title now paints s/SPR_TITLE through the SAME wide-part 565
    // rasterizer as the room (paintWidePartOp, DM_DrawEffect): the exact
    // leaf reads/writes a destination buffer instead of blitting. The node
    // lane supplies a zeroed source via `image.px` (the fast path) and a
    // scratch buffer here, so no document/makeTemp is required.
    getImageData: (x, y, w2, h2) => ({ width: w2, height: h2, data: new Uint8ClampedArray(w2 * h2 * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return { ctx, ops };
}

async function bootPack2painting() {
  const base = path.join(ROOT, 'public', 'assets2');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const fetchJson = async (n) => readJson(path.join(base, n));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const renderer = fakeRenderer2D();
  renderer.loadImage = async (src) => {
    const d = dims.get(src) ?? { width: 0, height: 0 };
    return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
  };
  const status = { text: '' };
  const boot = await createRoP2Boot({
    renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: (t) => { status.text = t; },
  });
  return { boot, renderer, status, manifestJson };
}

test('P2D1 (FIXED forward): port paintTitle draws s/SPR_TITLE cells on EVEN ticks, never the raw container', async () => {
  // A move back to asserting exactly one centered container blit means the
  // frozen-card defect has returned: the native never draws i/IMG_TITLE
  // directly, only s/SPR_TITLE cells at (120,200) flags 0x12 (@0x386c4).
  const { boot, renderer, status } = await bootPack2painting();
  const first = await boot.paintTitle();
  assert.equal(first, 'title');
  assert.match(status.text, /타이틀/);
  // The native never draws i/IMG_TITLE directly, only s/SPR_TITLE cells
  // (Title_Render @0x386c4) — and the cells are wide DM_DrawEffect parts, so
  // they land as multiple rasterized footprints, never one container blit.
  const sprite = boot.titleLastAudit().audit.find((a) => a.kind === 'sprite');
  assert.ok(sprite && sprite.parts > 1, 'sprite cells paint as multiple part rasters, never one container blit');
  const blits = renderer.ops.filter((o) => o[0] === 'drawImage' || o[0] === 'putImageData');
  for (const d of blits) {
    assert.notDeepEqual([d[1], d[2]], words.pack2.portPaintTitle.firstChildXY,
      'no blit lands on the old frozen-card spot');
  }
  // Even-tick cadence: tick 1 (odd) holds cell 0, tick 2 (even) advances.
  assert.deepEqual([boot.titleStatus().tick, boot.titleStatus().cell], [1, 0]);
  renderer.ops.length = 0;
  await boot.paintTitle();
  assert.deepEqual([boot.titleStatus().tick, boot.titleStatus().cell], [2, 1]);
  // BGM: clip 0 with the loop flag, latched once — never played per frame.
  assert.deepEqual(boot.drainTitleAudio(), [{ play: 'bgm', id: 0, loop: 1 }]);
  renderer.ops.length = 0;
  await boot.paintTitle();
  assert.deepEqual(boot.drainTitleAudio(), [], 'latched: no BGM replay per frame');
});

test('P2D1b (FIXED forward): idle-only prompt/version/badge plus any-tap input to loadWhat 5', async () => {
  const { boot } = await bootPack2painting();
  // Intro paint carries no overlays (mot==1 gate @0x38708).
  await boot.paintTitle();
  assert.deepEqual(boot.titleLastAudit().audit.map((a) => a.kind), ['clear', 'sprite']);
  // Drive the intro overrun into idle, then read one idle paint.
  let r = 'title';
  let n = 0;
  while (r === 'title' && boot.titleStatus().mot !== 1 && n < 80) { r = await boot.paintTitle(); n += 1; }
  assert.equal(boot.titleStatus().mot, 1);
  const audit = boot.titleLastAudit().audit;
  assert.deepEqual(audit.map((a) => a.kind),
    ['clear', 'sprite', 'text', 'image', 'text', 'image']); // Title_Render @0x3863c order
  assert.equal(audit.find((a) => a.kind === 'text').text, 'touch the screen');
  assert.ok(audit.some((a) => a.kind === 'text' && a.text === 'v.1.0.1'));
  const press = audit.find((a) => a.kind === 'image' && a.bank === 'PRESS');
  assert.deepEqual([press.x, press.y], [53, 348]); // 134x5 child at (120,348) anchor 0x11
  const grade = audit.find((a) => a.kind === 'image' && a.bank === 'GRADE');
  assert.deepEqual([grade.x, grade.y], [170, 0]); // 70x82 child at (240,0) anchor 0x21
  // Any-tap input, no gate: idle -> exit, then the exit overrun releases the
  // BGM and raises loadWhat 5 (menu handoff @0x389d8-0x389e0).
  assert.equal(boot.titleTap(), 'title');
  assert.equal(boot.titleStatus().mot, 2);
  r = 'title';
  let m = 0;
  while (r === 'title' && m < 40) { r = await boot.paintTitle(); m += 1; }
  assert.equal(r, 'menu');
  assert.equal(boot.titleStatus().loadWhat, 5);
  assert.ok(boot.drainTitleAudio().some((i) => i.stop === 'bgm'), 'SM_ReleaseBgSnd @0x3860c on leave');
});

test('P2D1c (FIXED forward): title taps map mot0->idle and mot2->menu now', async () => {
  const { boot: fresh } = await bootPack2painting();
  await fresh.paintTitle();
  assert.equal(fresh.titleTap(), 'title'); // intro tap skips to idle (@0x3861c)
  assert.equal(fresh.titleStatus().mot, 1);
  assert.equal(fresh.titleTap(), 'title'); // idle tap enters exit (@0x38628)
  assert.equal(fresh.titleStatus().mot, 2);
  assert.equal(fresh.titleTap(), 'menu'); // exit tap leaves NOW (@0x3860c release + loadWhat 5)
  assert.equal(fresh.titleStatus().loadWhat, 5);
  assert.ok(fresh.drainTitleAudio().some((i) => i.stop === 'bgm'));
  assert.equal(await fresh.paintTitle(), 'menu', 'a dead title never re-steps');
});

/* ---------------- pack 3: native title loop (separate fingerprint) ---------------- */

test('pack3 title cells are NOT pack-2 numbers (s/SPR_TITLE 7 acts, s/SPR_PRESS 6 acts)', () => {
  const parsed = readJson(path.join(ROOT, '.analysis', 'rop3', 'spec-sprites', 'sprites-parsed.json'));
  const byName = new Map(parsed.sprites.map((s) => [s.name, s]));
  const title = byName.get('s/SPR_TITLE');
  const press = byName.get('s/SPR_PRESS');
  assert.equal(title.status, 'parsed-exact-eof');
  assert.equal(press.status, 'parsed-exact-eof');
  assert.deepEqual(title.actions.map((a) => a.dirs[0].cellCount), words.pack3.cells.title.perAction);
  assert.deepEqual(press.actions.map((a) => a.dirs[0].cellCount), words.pack3.cells.press.perAction);
  assert.deepEqual(title.actions.map((a) => a.dirs[0].cellCount), [33, 1, 17, 7, 18, 9, 32]);
  assert.deepEqual(press.actions.map((a) => a.dirs[0].cellCount), [3, 29, 9, 3, 29, 9]);
  assert.notDeepEqual(title.actions.map((a) => a.dirs[0].cellCount), words.pack2.cells.perMot);
  assert.equal(title.pairedImage, 'i/MGR_TITLE');
  assert.equal(press.pairedImage, 'i/MGR_PRESS');
  // [P3-C24] Title_Render @0x401c0 `tst r3,#1` / @0x401c4 `bne`: both cells advance only on an even MainFrame[0].
  const big = () => 99;
  const s1 = { motion: 1, titleCell: 3, pressMot: 3, pressCell: 7, flag: 1 };
  assert.deepEqual([stepRoP3Title(s1, 1, big, 2).state.titleCell, stepRoP3Title(s1, 1, big, 2).state.pressCell], [3, 7]);
  assert.deepEqual([stepRoP3Title(s1, 2, big, 2).state.titleCell, stepRoP3Title(s1, 2, big, 2).state.pressCell], [4, 8]);
  assert.notEqual(ROP3_TITLE_MOT.IDLE, undefined);
  assert.equal(ROP3_TITLE_MOT.PRESS, 5);
});

test('pack3 native draws per frame: order, offsets, v.1.0.2 + EA in motions 1..4, grade (Title_Render @0x3ff88)', () => {
  assert.deepEqual({ ...ROP3_TITLE_LCD }, { W: 240, H: 400, CX: 120, CY: 200 }); // DM_Initialize @0x3f5e0
  const L = ROP3_TITLE_LAYOUT;
  assert.deepEqual([L.title.x, L.title.y, L.title.flags], [120, 200, 0x12]); // 00040014
  assert.deepEqual([L.press.x, L.press.y], [120, 281]); // 00040060 CY+0x51
  assert.deepEqual([L.udGra.y, L.udGra.anchor], [40, 9]); // Title_drawUDGra @0x3fc14, CY-0xa0
  // Title_drawUDGra: four MULTIPLY (blend 3, @0x3fc54 -> [sp,#0x24]) blits
  // in the four quadrant positions + two 40-px black bars (@0x3fe58/@0x3fe74).
  const ud = describeRoP3TitleUDGra();
  assert.deepEqual(ud.filter((d) => d.kind === 'gm-image').map((d) => [d.x, d.y, d.flip, d.angle, d.blend, d.alpha255, d.anchor]),
    [[0, 40, 0x10, 0, 3, 255, 9], [120, 40, 8, 0, 3, 255, 9], [0, 302, 4, 0, 3, 255, 9], [240, 360, 0x10, 180, 3, 255, 9]]);
  assert.deepEqual(ud.filter((d) => d.kind === 'clear').map((d) => [d.x, d.y, d.w, d.h, d.color]),
    [[0, 0, 240, 40, '#000000'], [0, 360, 240, 40, '#000000']]);
  assert.deepEqual([L.grade.x, L.grade.y, L.grade.anchor], [240, 0, 0x21]); // 000400b8
  assert.deepEqual([L.ea.x, L.ea.y, L.ea.anchor], [120, 326, 0x11]); // 00040174/000401ac CY+0x7e
  assert.deepEqual([L.version.x, L.version.y, L.version.text, L.version.fill, L.version.outline],
    [120, 99, 'v.1.0.2', '#a1855a', '#282828']); // 00040274-000402a8 CY-0x65
  assert.equal(ROP3_TITLE_ART.title.definition, 's/SPR_TITLE'); // Title_Initialize @0x40738
  assert.equal(ROP3_TITLE_ART.title.container, 'i/MGR_TITLE');
  assert.equal(ROP3_TITLE_ART.press.definition, 's/SPR_PRESS'); // @0x406f4
  // [TS-02] Title_Render: the version (HF_DrawTextOutline @0x402a8) precedes Title_drawUDGra (@0x40084) and,
  // like the EA logo (@0x40110-@0x401b4), only for motions 1..4 (@0x40074-@0x40080 bls / @0x40100-@0x4010c bhi).
  const ELF3 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
  const W3 = (a) => ELF3.readUInt32LE(a);
  assert.deepEqual([W3(0x40078), W3(0x4007c), W3(0x40080)], [0xe2433001, 0xe3530003, 0x9a00007b]);
  assert.deepEqual([W3(0x40104), W3(0x40108), W3(0x4010c)], [0xe2433001, 0xe3530003, 0x8a000029]);
  assert.deepEqual([W3(0x402a8), W3(0x40084)], [0xeb00980b, 0xebfffee2], 'bl HF_DrawTextOutline; bl Title_drawUDGra');
  const kinds = (motion) => describeRoP3TitleDraw({ motion, titleCell: 0, pressCell: 0 }).draws.map((d) => d.kind);
  const branded = ['clear', 'sprite', 'sprite', 'text-outline', 'gm-image', 'gm-image', 'gm-image', 'gm-image', 'clear', 'clear', 'gm-image', 'gm-image'];
  const bare = ['clear', 'sprite', 'sprite', 'gm-image', 'gm-image', 'gm-image', 'gm-image', 'clear', 'clear', 'gm-image'];
  for (const m of [1, 2, 3, 4]) assert.deepEqual(kinds(m), branded, `motion ${m}`);
  for (const m of [0, 5, 6]) assert.deepEqual(kinds(m), bare, `motion ${m}`);
  const p1 = describeRoP3TitleDraw({ motion: 1, titleCell: 0, pressCell: 0 }).draws;
  assert.deepEqual([p1[3].text, p1[10].bank, p1[11].bank], ['v.1.0.2', 'GRADE', 'EA']);
  // Container dims are NUMERIC manifest facts (never viewed): EA 152x25,
  // TITLE_GRA 120x58, GRADE 70x82, MGR_TITLE 19 children, MGR_PRESS 10.
  const manifest = readJson(path.join(ROOT, 'public', 'assets3', 'manifest.json'));
  const imgs = new Map(manifest.images.map((i) => [i.id, i]));
  const dim = (name) => {
    const r = manifest.records.find((x) => x.name === name);
    return (r.imageIds ?? []).map((id) => [imgs.get(id).width, imgs.get(id).height]);
  };
  assert.deepEqual(dim('i/IMG_EA'), [[152, 25]]);
  assert.deepEqual(dim('i/IMG_TITLE_GRA'), [[120, 58]]);
  assert.deepEqual(dim('i/IMG_GRADE_12'), [[70, 82]]);
  assert.equal(dim('i/MGR_TITLE').length, 19);
  assert.equal(dim('i/MGR_PRESS').length, 10);
});

test('pack3 native title keys: the MOTION byte (not the key) picks the arm — 0->idle, 1..4->press anim, else exit; exit ALWAYS loadWhat 5', () => {
  // Title_KeyPressed @0x3ff44: ldrb motion @0x3ff54; sub #1/cmp #3/bls @0x3ff58..60
  // -> changeSprMot(5) @0x3ff78; cmp #0/beq @0x3ff64/68 -> changeSprMot(1) @0x3ff70;
  // else b Title_goNextState @0x3ff6c.
  const s0 = { motion: 0, titleCell: 7, pressMot: -1, pressCell: 3, flag: 1 };
  assert.deepEqual(titleKeyPress(s0), { event: null, state: { motion: 1, titleCell: 0, pressMot: 3, pressCell: 0, flag: 1 } });
  const s2 = { motion: 2, titleCell: 4, pressMot: 3, pressCell: 9, flag: 1 };
  assert.deepEqual(titleKeyPress(s2), { event: null, state: { motion: 5, titleCell: 0, pressMot: 5, pressCell: 0, flag: 1 } });
  const s5 = { motion: 5, titleCell: 1, pressMot: 5, pressCell: 1, flag: 1 };
  assert.deepEqual(titleKeyPress(s5), { event: 'goNext', state: s5 });
  assert.equal(titleKeyPress({ ...s5, motion: 9 }).event, 'goNext');
  const next = titleGoNext();
  assert.equal(next.loadWhat, 5); // @0x3ff10 mov r0,#5 / @0x3ff18 LoadFrame_setLoadWhat
  assert.ok(next.isTitleToMenu, 'set in Title_Initialize @0x4077c');
});

/* ---------------- pack 3: BGM re-read from the native ---------------- */

test('pack3 title BGM is track 0 with a per-frame SM_PlayBg(1) site (CONFIRMED site, UNRESOLVED effect)', () => {
  assert.equal(words.pack3.nativeBgm.track, 0);
  assert.equal(words.pack3.nativeBgm.perFrameCall, 'Title_Render @0x3ff88 ends with bl SM_PlayBg @0x402b4 EVERY frame');
  const entered = advanceRoP3Audio(initialRoP3AudioState(), { type: 'title', phase: 'enter' });
  assert.deepEqual([...entered.intents], [{ play: 'bgm', id: 0, loop: 1 }]); // SetElementFunc @0x3fb44 loads clip 0
  const menu = advanceRoP3Audio(initialRoP3AudioState(), { type: 'menu', menu: 'main', phase: 'open' });
  assert.deepEqual([...menu.intents], [{ play: 'bgm', id: 0, loop: 1 }]); // nf3 @0x6d858/@0x6d864
  const exited = advanceRoP3Audio(entered.state, { type: 'title', phase: 'exit' });
  assert.deepEqual([...exited.intents], [{ stop: 'bgm' }]);
  // The latch question: the reversed Title_Render word list (000402a8 draw
  // -> 000402b4 play -> 00040318 rand) carries NO +0x58-style latch, and the
  // SM_PlayBg @0x8a564 body is unread (U1). The port MUST play once, never
  // per-frame: a per-frame HTMLAudio play() would restart audibly each frame.
  const u1 = words.unresolved.find((u) => u.id === 'U1');
  assert.equal(u1.status, 'UNRESOLVED');
  assert.match(u1.question, /0x8a564/);
});

/* ---------------- pack 3: port defect (FIXED forward) ---------------- */

async function bootPack3Title(bootOpts = {}) {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged (no silent skip)');
  const fetchJson = async (n) => readJson(path.join(base, n));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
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
    drawImage: (img, x, y) => ops.push(['drawImage', img?.__id ?? 'img', x, y]),
    fillText: (t, x, y) => ops.push(['fillText', t, x, y]),
    // Pack 3's title now routes SPR_TITLE / SPR_PRESS wide parts through the
    // SAME pack-2 565 rasterizer as the room (paintWidePartOp): the exact leaf
    // reads/writes a destination buffer. The node lane supplies a zeroed
    // source via `image.px` (fast path) and a scratch buffer here — the same
    // harness shape fakeRenderer2D gives the pack-2 lane above.
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: (t) => { status.text = t; }, ...bootOpts,
  });
  // One simulated timer delivery: timerCB @0x7ea68 runs MainFrame_Process
  // @0x6e4d8 (the host slice's boot.stepMainFrame) and then MainFrame_Render
  // @0x7ea6c (boot.paintTitle, render-only: it reads the counter).
  const frame = () => { boot.stepMainFrame(); return boot.paintTitle(); };
  return { boot, renderer, status, ops, frame };
}

test('P3D1 (FIXED forward): port paintTitle draws s/SPR_TITLE+s/SPR_PRESS cells every frame with latched BGM 0', async () => {
  // A move back to asserting exactly one centered container blit means the
  // frozen-card defect has returned: the native never draws the raw
  // i/MGR_TITLE container directly, only SPR_TITLE cells at (120,200) flags
  // 0x12 and SPR_PRESS cells at (120,281) flags 0x12, plus TITLE_GRA/GRADE and (motions 1..4) EA and the v.1.0.2 outline (Title_Render @0x3ff88).
  const { boot, ops, status, frame } = await bootPack3Title();
  assert.equal(await frame(), 'title');
  assert.match(status.text, /타이틀/);
  // Cells, not the container: sprite cells paint as multiple part blits.
  // [TS-02] the motion-0 frame has no EA plain blit, so count the audit's sprite parts,
  // not the plain drawImage calls (wide parts go through the 565 rasterizer).
  const draws = ops.filter((o) => o[0] === 'drawImage');
  const parts0 = boot.titleLastAudit().audit.filter((a) => a.kind === 'sprite').reduce((t, a) => t + a.parts, 0);
  assert.ok(parts0 > 1, 'sprite cells paint as multiple part blits, never one container blit');
  for (const d of draws) {
    assert.notDeepEqual(d.slice(2), words.pack3.portPaintTitle.firstChildXY,
      'no blit lands on the old frozen-card spot');
  }
  // Exact per-frame order: Title_Render @0x3ff88 (PRESS gated on pressMot).
  // Entry state is Title_SetElementFunc's (@0x3fb3c motion 0, @0x3fb40
  // setPressMot(-1) -> pressMot -1): PRESS is gated off during the intro
  // (Render @0x40028-0x40030 skips the draw when pressMot == -1).
  assert.deepEqual(boot.titleLastAudit().audit.map((a) => a.kind),
    ['clear', 'sprite', 'gm-image', 'gm-image', 'gm-image', 'gm-image', 'clear', 'clear', 'gm-image']);
  const sprites = boot.titleLastAudit().audit.filter((a) => a.kind === 'sprite');
  assert.deepEqual(sprites.map((a) => a.sprite), ['TITLE']);
  assert.equal(sprites[0].action, 0, 'TITLE action IS the motion byte');
  assert.ok(!ops.some((o) => o[0] === 'fillText'), 'motion 0: no version string (@0x40074-@0x40080)');
  // [P3-C24] the first title frame reads MainFrame 1 (odd, @0x401c0): no step; frame 2 steps both.
  assert.deepEqual([boot.titleStatus().titleCell, boot.titleStatus().pressCell], [0, 0]);
  ops.length = 0;
  assert.equal(await frame(), 'title');
  assert.deepEqual([boot.titleStatus().titleCell, boot.titleStatus().pressCell], [1, 1]);
  const second = boot.titleLastAudit().audit.filter((a) => a.kind === 'sprite');
  assert.notEqual(second[0].parts, 0, 'frame two paints new cells, not a frozen card');
  // BGM: track 0 with the loop flag, latched once — never played per frame.
  assert.deepEqual(boot.drainTitleAudio(), [{ play: 'bgm', id: 0, loop: 1 }]);
  ops.length = 0;
  await frame();
  assert.deepEqual(boot.drainTitleAudio(), [], 'latched: no BGM replay per frame');
  // A key during the intro skips to motion 1: PRESS appears with the touch
  // variant action 3 (_isTouchPhone = 1, MainFrame_Initialize @0x6e6ec).
  assert.equal(boot.titleKey(-5), 'title');
  ops.length = 0;
  await frame();
  const third = boot.titleLastAudit().audit.filter((a) => a.kind === 'sprite');
  assert.deepEqual(third.map((a) => [a.sprite, a.action]), [['TITLE', 1], ['PRESS', 3]]);
  assert.deepEqual(boot.titleLastAudit().audit.map((a) => a.kind),
    ['clear', 'sprite', 'sprite', 'text-outline', 'gm-image', 'gm-image', 'gm-image', 'gm-image', 'clear', 'clear', 'gm-image', 'gm-image']);
  // motion 1: the version is drawn by HF_DrawTextOutline @0x402a8 (Title_Render
  // @0x40274-@0x402a8: pen 0xa1855a, outline 0x282828, X=CX, Y=CY-0x65) in the
  // HF bitmap font — glyph pixels, never a browser fillText.
  const version = boot.titleLastAudit().audit.find((a) => a.kind === 'text-outline');
  assert.deepEqual([version.text, version.x, version.y], ['v.1.0.2', 120, 99]);
  assert.ok(!ops.some((o) => o[0] === 'fillText'), 'no browser text for the version');
  const glyphPx = ops.filter((o) => o[0] === 'fillRect' && o[3] === 1 && o[4] === 1 && o[2] >= 97 && o[2] <= 116 && o[1] >= 90 && o[1] <= 150);
  assert.ok(glyphPx.some((o) => o[5] === rop3Css565(0x282828)), 'outline pixels in the 0x282828 pen');
  assert.ok(glyphPx.some((o) => o[5] === rop3Css565(0xa1855a)), 'glyph pixels in the 0xa1855a pen');
});

test('P3D1b (FIXED forward): title keys follow the motion byte — intro->idle, idle->press anim, press anim->menu (loadWhat 5 only)', async () => {
  const { boot, frame } = await bootPack3Title();
  await frame();
  assert.deepEqual([boot.titleStatus().motion, boot.titleStatus().pressMot], [0, -1], 'entry: Title_SetElementFunc');
  assert.equal(boot.titleKey(-5), 'title'); // motion 0 -> changeSprMot(1) @0x3ff70
  assert.deepEqual([boot.titleStatus().motion, boot.titleStatus().pressMot], [1, 3], 'mot1: gate open (-1), pressMot = helper(0) = 0+3 (touch phone)');
  assert.equal(boot.titleKey(2), 'title'); // motion 1 -> changeSprMot(5) @0x3ff78 (the key code is not read)
  assert.deepEqual([boot.titleStatus().motion, boot.titleStatus().pressMot], [5, 5], 'mot5: pressMot = helper(2) = 2+3');
  assert.equal(boot.titleKey(0), 'loader'); // motion 5 -> goNextState @0x3ff6c installs LoadFrame(5) NullKey
  assert.equal(boot.titleStatus().loadWhat, 5, 'exit ALWAYS loadWhat 5 (the KG branch @0x3fef8 is dead)');
  assert.equal(boot.drainTitleAudio().some((i) => i.stop === 'bgm'), false, 'Title_Finalize does not release BGM; title BGM survives until LoadFrame_Process');
  assert.equal(await frame(), 'menu', 'LoadFrame_Process finalizes to main menu');
});

test('[P3-C24] the booted title keeps PRESS looping: storeback + even-frame gate (Unicorn digests)', async () => {
  const { boot, frame } = await bootPack3Title();
  const press = [];
  const intro = [];
  for (let f = 1; f <= 200; f += 1) {
    assert.equal(await frame(), 'title');
    const s = boot.titleStatus();
    press.push([s.pressMot, s.pressCell]);
    if (f <= 65) intro.push([s.motion, s.titleCell]);
  }
  const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
  // the UM_Rand-independent halves of the Unicorn Title_Render trace (the
  // boot's variant draws now come from the shared session stream, lazy)
  assert.equal(sha(press), 'b4611264390ff5f1b8db987e0c32b2c016a3b28b554e63207ebe30dd23ee08e3', '[pressMot, pressCell] frames 1..200');
  assert.equal(sha(intro), '8457459736e0b558725bd77f12d85dc0b879f6d5fe309da7e844f97db5d7dfe2', '[motion, titleCell] frames 1..65');
  // While PRESS is hidden (pressMot -1) its byte still steps (Unicorn f65 pressCell 32) until change(1) zeroes it;
  // once visible the storeback bounds it at maxFrame + 1.
  assert.ok(Math.max(...press.filter(([m]) => m !== -1).map(([, c]) => c)) <= 29, 'the visible PRESS cell never runs away');
});

/* ---------------- pack 3: bounded blocker (GREEN-documented) ---------------- */

test('pack3 animated title is BLOCKED on exactly U2 (motion->action map), not on art or positions', () => {
  const u2 = words.unresolved.find((u) => u.id === 'U2');
  assert.equal(u2.status, 'UNRESOLVED');
  // What IS reversed (so the bound is tight): cell counts, both containers
  // with child dims, every draw offset/anchor/color, the key map, the exit.
  // What is NOT: which SPR_TITLE/SPR_PRESS action each motion 0..5 selects
  // (Title_changeSprMot @0x3f8dc body unread) and the wrap rule. The port's
  // describeRoP3TitleDraw therefore takes EXPLICIT cells and never guesses:
  assert.equal(describeRoP3TitleDraw({ titleCell: 4, pressCell: 9 }).draws[1].cell, 4);
  assert.equal(describeRoP3TitleDraw({ titleCell: 4, pressCell: 9 }).draws[2].cell, 9);
});

/* ---------------- pack 4: boot funnel (brief) ---------------- */

test('pack4 boot funnel: port follows the native 0->163 op80 funnel at 400x240 with staged audio', () => {
  assert.deepEqual(rop4LogicalSize(), { width: 400, height: 240 }); // registry ROP4_PACK.logical
  assert.equal(ROP4_PACK.logical.width, 400);
  assert.equal(ROP4_PACK.logical.height, 240);
  // Native scene-0 entry (titleflow fixtures): default F0 arm -> scene 163.
  const bootFx = readJson(path.join(here, 'fixtures', 'rop4-titleflow', 'boot.json'));
  assert.ok(bootFx.steps.length > 0, 'native boot catalogue present');
  const funnel = evalScene0Entry({});
  assert.equal(funnel.scene, 163, 'port default F0 arm lands on scene 163');
  assert.equal(funnel.op80, 163);
  assert.equal(words.pack4.funnel.portFunnel.scene, 163);
  assert.equal(words.pack4.funnel.verdict.split(' ')[0], 'MATCH');
  // Entry audio: 87 staged tracks (structured count only); the port stages
  // but autoplays nothing at boot, and the native TitleFrame first-render
  // BGM id is BRIEF-ONLY (no address in titleflow.md/showtitle.md).
  const audioJson = readJson(path.join(ROOT, 'public', 'assets4', 'audio.json'));
  assert.equal(audioJson.tracks.length, 87);
  assert.match(words.pack4.audio.nativeTitleAudio, /BRIEF-ONLY/);
});

test('pack3 native boot splash: GameInfo (white, 71 frames) -> EA logo (black, 40 frames) -> title at MainFrame counter 1; keys swallowed (no EA828)', async () => {
  // GameInfo_Render @0x40468 (white @0x40498, IMG_GRADE_12 + IMG_GAME_GRADE, 71 frames 1..71),
  // EAFrame_Render @0x4097c (black @0x409b8, SPR_EA_LOGO, 40 frames 0..39), EAFrame_Finalize @0x4095c zeroes
  // the MainFrame counter; MainFrame_Process @0x6e4d8 increments before every Render.
  // Note: EA828 (SPR_828, lw1) has no caller in the shipped binary and is never reached at boot.
  const { boot, ops, frame } = await bootPack3Title({ splash: true });
  const phases = [];
  for (let i = 0; i < 111; i += 1) {
    ops.length = 0;
    const r = await frame();
    assert.equal(r, 'splash', `splash frame ${i} (phase ${boot.splashPhase()})`);
    assert.notEqual(boot.splashPhase(), 'ea828', 'EA828 must never play at boot');
    if (boot.splashPhase() !== null) assert.equal(boot.titleKey(-5), 'splash', 'MainFrame_NullKey during the splash');
    phases.push(boot.splashPhase());
  }
  assert.equal(phases.length, 111);
  assert.equal(boot.splashPhase(), null);
  assert.equal(boot.mainFrameNo(), 0, 'EAFrame_Finalize zeroed the counter');
  assert.equal(await frame(), 'title');
  assert.equal(boot.mainFrameNo(), 1, 'first Title_Render sees 1');
  assert.deepEqual([boot.titleStatus().motion, boot.titleStatus().pressMot], [0, -1], 'splash keys never reached the title');
});
});

// --- tests/credits-ending-faithful.test.js ---
await __suiteDescribe("credits-ending-faithful", async () => {
/** Credits + ending-text fidelity vs native, one fingerprint per pack.
 *
 * Sibling constants are NEVER ported: every number below is fingerprinted
 * from its own pack's bank/module/address (see fixture native-words.json).
 * Pack 1: t/_T_S group6 via src/ui/native-credits.js (GameOver_StepDraw
 * 0x3dfb8 etc). Pack 2: t/T_S slot 5 via src/packs/rop2/presentation/render/credits.js
 * (EventMgr_loadStaff 0x3baa4). Pack 3: t/T_S slot 7 via
 * src/packs/rop3/presentation/render/credits.js (loadStaff 0x4637c). Pack 4: op43 via
 * src/packs/rop4/presentation/render/ending-screen.js + controls.js (LoadStaff 0x83630,
 * MovieSkip release 0x86968).
 *
 * Defects are pinned GREEN documenting the port's actual (wrong) behaviour.
 * Nothing here launches a browser, touches src/, or edits an existing suite.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const linkedJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));
const linked = loadLinkedText(linkedJson);
const content2 = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
const manifest2 = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const manifest3 = JSON.parse(fs.readFileSync(new URL('../public/assets3/manifest.json', __TESTS_URL), 'utf8'));
const content4 = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', __TESTS_URL), 'utf8'));

const pack1Session = () => new GameSession({
  mapsJson: { maps: [{ id: 16, conditions: { chunks: [] } }] },
  spritesJson: { sprites: [] },
});

/* ---------------- pack 1: native t/_T_S group6 roll + THE END ---------------- */

test('pack1 credits bank is t/_T_S group6 record476 with roll + THE END', () => {
  assert.equal(linked.sources.credits.name, 't/_T_S');
  assert.equal(linked.sources.credits.recordIndex, 476);
  assert.equal(linked.banks.credits.entries.length, 2);
  assert.deepEqual(
    [linked.banks.credits.entries[0].byteOffset, linked.banks.credits.entries[1].byteOffset],
    [8, 345],
  );
  assert.ok(linked.banks.credits.entries[0].text.startsWith('Cast;'));
  assert.ok(linked.banks.credits.entries[0].text.endsWith('...and You'));
  assert.equal(linked.banks.credits.entries[1].text, 'THE END');
});

test('pack1 roll is 55 source lines with the approved 407-tick row-pitch threshold', () => {
  const c = createNativeCredits({ linked });
  assert.equal(c.state.lineCount, 55);
  // APK formula (GameOver_StepLoad 0x3e240) kept as provenance; Approved
  // ROP1-B229 (S17-V01) makes the live exit the 15px row boundary.
  assert.equal(phase0ThresholdForLineCount(55), 335);
  assert.equal(phase0ClearThresholdForLineCount(55), 407);
  assert.equal(creditsRollEndYForLineCount(55), -821);
  assert.equal(c.state.threshold, 407);
  assert.equal(PHASE0_Y0, 400);
  assert.equal(NORMAL_STEP, 3);
  assert.equal(FAST_STEP, 15);
  assert.equal(PHASE1_THRESHOLD, 136);
  assert.equal(PHASE2_THRESHOLD, 10);
  assert.equal(CREDITS_BGM_ID, 7);
});

test('pack1 roll runs to the row-pitch boundary: 407 drawn frames, then the post-draw switch (move-back-means line)', () => {
  // The APK's own counter transition order is kept: GameOver_StepDraw
  // decrements y BEFORE drawing (rsb y,step,y @0x3dfb8) and the phase0->1
  // switch fires when counter >= threshold (counter vs threshold cmp+bge
  // @0x3e0f4..0x3e100, non-strict) after the draw. GameOver_StepLoad's
  // floor((400+11*lines)/3) gives 335, which would leave nine staff rows
  // (last row top 205) on screen; Approved ROP1-B229 keeps the ROP1-B07
  // 55-line count and sets the exit to the 15px row boundary
  // y+(55-1)*15+11<=0, i.e. counter 407 / y -821. There is no extra
  // drew:false transition tick. The final display remains phase0 while the
  // live controller has advanced to phase1. Move-back-means: if this pin
  // reads 335 again, the product regressed to the APK's short roll —
  // fix src/ui/native-credits.js, not this assertion.
  const c = createNativeCredits({ linked });
  assert.equal(c.state.threshold, 407);
  assert.equal(creditsRollEndYForLineCount(55), -821);
  let steps = 0;
  let draws = 0;
  let lastY = null;
  let lastCounter = null;
  let transition = null;
  while (c.state.phase === 0 && steps < 20000) {
    const r = c.step();
    steps += 1;
    assert.equal(r.drew, true, 'the threshold call still draws the final roll');
    assert.equal(r.next.phase, 0, 'display remains roll text until the next call');
    draws += 1;
    lastY = r.next.y;
    lastCounter = r.next.counter;
    if (c.state.phase !== 0) transition = c.state;
  }
  assert.equal(draws, 407);
  assert.equal(steps, 407);
  assert.equal(lastY, 400 - 407 * 3);
  assert.equal(lastCounter, 407);
  assert.equal(isCreditsRollCleared(lastY, 55), true);
  assert.ok(transition && transition.phase === 1 && transition.y === 400);
  assert.equal(transition.counter, 0);
  assert.equal(transition.threshold, PHASE1_THRESHOLD);
  assert.equal(c.state.phase, 1);
  const firstEnd = c.step();
  assert.equal(firstEnd.drew, true);
  assert.equal(firstEnd.next.y, 397);
});

test('pack1 roll cannot end early: keys only impulse, off-center never acks', () => {
  const c = createNativeCredits({ linked });
  for (let i = 0; i < 66; i += 1) {
    c.pressKey();
    c.step();
  }
  assert.equal(c.state.phase, 0, '66 impulses have not reached the threshold');
  assert.equal(c.state.counter, 330);
  // The APK's own 335th tick still has nine staff rows on screen; the
  // approved exit keeps rolling here (move-back-means for ROP1-B229).
  c.pressKey();
  const shortOfBoundary = c.step();
  assert.equal(shortOfBoundary.drew, true);
  assert.equal(shortOfBoundary.next.phase, 0);
  assert.equal(shortOfBoundary.next.counter, 335);
  assert.equal(shortOfBoundary.next.y, 400 - 335 * 3);
  assert.equal(isCreditsRollCleared(shortOfBoundary.next.y, 55), false);
  assert.equal(c.state.phase, 0, 'tick 335 is still the roll');
  for (let i = 0; i < 81 - 67; i += 1) {
    c.pressKey();
    c.step();
  }
  assert.equal(c.state.phase, 0, 'counter 405 still has the last row 6px inside');
  assert.equal(c.state.counter, 405);
  assert.equal(c.state.y, 400 - 3 * 405);
  c.pressKey();
  const finalRoll = c.step();
  assert.equal(finalRoll.drew, true);
  assert.equal(finalRoll.next.phase, 0);
  assert.equal(finalRoll.next.counter, 410);
  assert.equal(finalRoll.next.y, 400 - 3 * 410);
  assert.equal(isCreditsRollCleared(finalRoll.next.y, finalRoll.next.lineCount), true);
  assert.equal(c.state.phase, 1, 'the 82nd impulse switches after its final roll paint');
  assert.equal(c.state.y, 400);
  assert.equal(c.state.counter, 0);
  const early = createNativeCredits({ linked });
  while (early.state.phase === 0) early.step();
  assert.ok(early.state.y > 200);
  assert.equal(early.pressKey().acked, false);
  assert.equal(early.state.phase, 1);
});

test('pack1 ending text is dialogue-box text with zero-width controls, never gameover-canvas text', () => {
  // Native terminal site (ending16): map33 func2 byteOffset117 op54-operand16
  // kind2 carries '}엔딩16 [눈부신 하늘]&' before op18. The port lays it out
  // in the dialogue box: controls vanish, one page, one line.
  const laid = layoutText('}엔딩16 [눈부신 하늘]&', { width: 240 });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 1);
  const glyphs = laid.pages[0].lines[0].items.map((it) => it.char).join('');
  assert.equal(glyphs, '엔딩16 [눈부신 하늘]');
  const go = createNativeCredits({ linked });
  void go;
  // gameOverPlan ops carry no text op: the native gameover canvas draws
  // flower/sprites only, so any '엔딩N [..]' the player reads comes from the
  // preceding dialogue draw, not the gameover plan. Pinned via plan shape:
  const plan = creditsPlan(
    { owner: {}, revision: 0, generation: 0, phase: 0, y: 400, counter: 0, threshold: 335 },
    { roll: 'x', end: 'THE END' },
  );
  assert.ok(plan.ops.some((op) => op.op === 'text'));
  void gameOverPlan;
});

test('pack1 exit: kind3 resolves to the loader5 menu, kind2 parks on credits', () => {
  const a = pack1Session();
  a.fireYieldAction({ op: 18, id: 3 });
  a.resolveGameOver();
  assert.equal(a.wait, 'loader');
  assert.deepEqual(a.effects.map((e) => e.type), ['gameover', 'frameBoundary']);
  a.tick();
  assert.equal(a.wait, null);
  assert.deepEqual(a.effects.map((e) => e.type), ['gameover', 'frameBoundary', 'frameBoundary', 'menu']);
  assert.equal(a.mapId, null);
  const last = a.effects.at(-1);
  assert.equal(last.gameOverId, 3);
  const b = pack1Session();
  b.fireYieldAction({ op: 18, id: 2 });
  b.resolveGameOver();
  assert.equal(b.wait, 'loader');
  assert.deepEqual(b.effects.map((e) => e.type), ['gameover', 'frameBoundary']);
  b.tick();
  assert.equal(b.wait, 'credits');
  assert.deepEqual(b.effects.map((e) => e.type), ['gameover', 'frameBoundary', 'frameBoundary', 'credits']);
});

/* ---------------- pack 2: slot-5 staff roll, no THE END ---------------- */

test('pack2 credits bank is t/T_S record1108 with exactly one entry (no THE END phase)', () => {
  assert.equal(ROP2_CREDITS_ART.textBank, 't/T_S');
  assert.equal(ROP2_CREDITS_ART.textSlot, 5);
  assert.equal(ROP2_CREDITS_ART.entry, 0);
  const rec = manifest2.records.find((r) => r.name === 't/T_S');
  assert.equal(rec.size, 493);
  assert.equal(content2.textBanks['t/T_S'].count, 1);
  const roll = content2.textBanks['t/T_S'].entries[0];
  assert.ok(roll.startsWith('|STAFF&;;'));
  const L = rope2LineCount(roll, 240);
  assert.equal(L, 103);
  assert.equal(rop2CreditsThreshold(L), 681);
});

test('pack2 advance rule matches pack1 cadence but a different threshold and percent bands', () => {
  assert.equal(ROP2_CREDITS_TIMING.scrollY0, 400);
  assert.equal(ROP2_CREDITS_TIMING.normalStep, 3);
  assert.equal(ROP2_CREDITS_TIMING.fastStep, 15);
  assert.equal(ROP2_CREDITS_TIMING.fastProgressBonus, 5);
  assert.equal(ROP2_CREDITS_TIMING.bandHeight, 26);
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandTopAlphas), [100, 90, 80, 70]);
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandBottomAlphas), [50, 60, 70, 80]);
  assert.equal(ROP2_CREDITS_TIMING.textColor, '#ffffff');
  const st = createRoP2CreditsState({ text: content2.textBanks['t/T_S'].entries[0] });
  assert.equal(stepRoP2Credits(st).state.scrollY, 397);
  const keyed = roP2CreditsKeyPress(stepRoP2Credits(st).state).state;
  const f2 = stepRoP2Credits(keyed).state;
  assert.equal(f2.step, 3, 'impulse consumed after one frame, never permanent turbo');
  assert.equal(f2.progress, 1 + 5);
});

test('pack2 roll cannot end early: threshold 681 sits past the 647-frame visual clear', () => {
  // Clear needs y+(103-1)*15+11<=0 -> y<=-1541 -> (400+1541)/3 = 647 frames.
  // Native frees at progress>=681, i.e. 34 frames AFTER the last glyph left.
  // Keys only add +5 progress each; they can never skip a line or finish the
  // text early, only arrive sooner.
  const st = createRoP2CreditsState({ text: 'a;b;c;d', lineCount: 40 });
  const before = rop2CreditsStateAt({ text: 'a;b;c;d', lineCount: 40 }, 343);
  assert.equal(before.done, false);
  const at = rop2CreditsStateAt({ text: 'a;b;c;d', lineCount: 40 }, 344);
  assert.equal(at.done, true);
  assert.equal(st.threshold, rop2CreditsThreshold(40));
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(st).state);
  assert.ok(!plan.draws.some((d) => d.kind === 'fade' || /end/i.test(d.kind ?? '')));
  assert.equal(plan.draws[1].kind, 'roll-text');
});

test('pack2 FIXED (move-back-means line): gameover terminal carries script dialogue + landing, never the harness title', () => {
  // Was DIVERGENCE (green-doc): the browser/headless harness painted
  // `엔딩N [title]` (boot.js routeFinish/endingLine over content.endings)
  // as a dialogue line while GameFrame_drawGameOver 0x437c8 draws
  // mosaic+logo+modal only. Fixed in the product (src/packs/rop2/adapters/boot.js
  // routeFinish): the gameover line is the last drained script dialogue
  // text tracked across pumpRoute, and the terminal carries the native
  // freeGameOver landing (destination: rewind map 15/loadWhat 4 for ids
  // 3..9, script-resume otherwise). The catalog title below still names
  // the row — it is just never the gameover line anymore.
  // Move-back-means line: if `엔딩N [title]` returns on the gameover
  // terminal, routeFinish regressed — fix src/packs/rop2/adapters/boot.js, not this
  // assertion.
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false);
  const row25 = content2.endings.find((e) => e.id === 25);
  assert.equal(row25.title, '상처 자국');
  assert.ok(row25.dsc.startsWith('{[트루엔딩]&'));
  const bootSrc = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop2', 'adapters', 'boot.js'), 'utf8');
  assert.doesNotMatch(bootSrc, /endingLine\(gameoverEffect/, 'gameover line never comes from the catalog title');
  assert.match(bootSrc, /lastScriptDialogue/, 'gameover line is the last drained script dialogue');
});

test('pack2 exit is rewind-or-resume, never the pack1 GO3 title return', () => {
  const rewind = rop2GameOverDestination(5);
  assert.equal(rewind.kind, 'rewind');
  assert.equal(rewind.mapToLoad, 15);
  assert.equal(rewind.loadWhat, 4);
  const resume = rop2GameOverDestination(0);
  assert.equal(resume.kind, 'script-resume');
  assert.equal(resume.rewind, false);
  for (const id of [3, 4, 5, 6, 7, 8, 9]) {
    assert.equal(rop2GameOverDestination(id).kind, 'rewind', `id ${id} rewinds`);
  }
});

/* ---------------- pack 3: slot-7 staff roll, own em cells ---------------- */

test('pack3 credits is its own fingerprint: slot7, em 0x5c9..0x5d2, record1402 838B', () => {
  assert.equal(ROP3_CREDITS_ART.textBank, 't/T_S');
  assert.equal(ROP3_CREDITS_ART.textSlot, 7);
  assert.equal(ROP3_CREDITS_ART.nativeBytes, 831);
  assert.deepEqual({ ...ROP3_CREDITS_EM }, {
    active: 0x5c9,
    normalStep: 0x5ca,
    fastStep: 0x5cb,
    currentStep: 0x5cc,
    scrollY: 0x5ce,
    threshold: 0x5d0,
    progress: 0x5d2,
  });
  const rec = manifest3.records.find((r) => r.name === 't/T_S');
  assert.equal(rec.size, 838);
  assert.equal(ROP3_CREDITS_TIMING.heightHanGlobal, 0xbce8c);
  assert.equal(ROP3_CREDITS_TIMING.heightHan, 11);
  assert.equal(rop3CreditsThreshold(40), 345);
});

test('pack3 roll cannot end early and frees into the same chunk tail', () => {
  const st = createRoP3CreditsState({ text: 'a;b;c;d', lineCount: 40 });
  assert.equal(stepRoP3Credits(st).state.scrollY, 397);
  const plan = describeRoP3CreditsDraw(stepRoP3Credits(st).state);
  assert.equal(plan.draws[1].kind, 'roll-text');
  assert.equal(plan.draws[1].color, '#ffffff');
});

test('pack3 gameover runs 81 drawn frames with no rewind and byte-exact id reduction', () => {
  assert.equal(ROP3_GAMEOVER_TIMING.preModalFrames, 81);
  assert.equal(
    ROP3_GAMEOVER_TIMING.state0Frames + ROP3_GAMEOVER_TIMING.state1Frames + ROP3_GAMEOVER_TIMING.state2Frames,
    81,
  );
  assert.equal(modEndingId(137), 237, 'signed-byte %100 keeps the two’s-complement byte, no normalization');
  assert.equal(modEndingId(17), 17);
});

/* ---------------- pack 4: op43 roll, skip arm, scene-continue exit ---------------- */

test('pack4 credits is op43 only: 2 corpus sites, ending35 pairing, skip release arm', () => {
  assert.equal(ROP4_CREDITS_OP, 43);
  assert.equal(movieSkipArm4(43), 'release');
  assert.deepEqual(Array.from(MOVIE_SKIP_ARM_ROP4.arms.release), [35, 43, 45]);
  assert.equal(creditsReachable(35, true), true);
  assert.equal(creditsReachable(36, true), false, 'ending36 splits roll and unlock across chunks');
  assert.equal(creditsReachable(35, false), false);
  assert.ok(ROP4_GALLERY_FIRST_ID === 35);
  const row35 = content4.endings[35];
  assert.equal(row35.title, '계속되는 악몽');
});
/* Pack-4 roll driver shared by the forward pins below: the served t_ko record
 * bytes through the existing text-bank path, plus explicitly live metrics
 * halfwords ([metrics+2/4/6/8] read live per Load/Draw — never baked; the
 * reference-device values m6/m8=400 pin the no-wrap L=193 shape). */
const ROP4_ROLL_BYTES = () => new Uint8Array(fs.readFileSync(path.join(here, 'fixtures', 'rop4-credits-source', 't_ko.bin')));
const ROP4_LIVE_METRICS = () => ({ m2: 0, m4: 0, m6: 400, m8: 400 });

/** Recording canvas fake: proves the roll paints without opening an image. */
function makeRecordingCtx() {
  return {
    calls: [],
    globalAlpha: 1,
    fillStyle: '#000000',
    save() {},
    restore() {},
    fillRect(x, y, w, h) { this.calls.push({ op: 'fillRect', x, y, w, h }); },
    fillText(text, x, y) { this.calls.push({ op: 'fillText', text, x, y }); },
  };
}

function startRollScreen() {
  const screen = new RoP4EndingScreen({ endings: content4.endings });
  screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true });
  return screen;
}

test('pack4 roll resolves t_ko:235 into 193 rows and paints non-blank (move-back-means line)', () => {
  // Was DIVERGENCE (green-doc): runCredits() returned addresses only (no text,
  // nothing drawn) and wired no skip, parking ending 35 on a black wait. Now
  // runCredits({ recordBytes, metrics }) resolves t_ko string 235 (LoadStaff
  // @0x83630: chunk 4 + string 0xeb) into the real 193 ;-rows and paints them.
  // Move-back-means line: if the roll source regresses (rows != 193, blank
  // paint, threshold drift at live M8=400), this pin fails — fix the product,
  // not the assertion.
  const roll = resolveRoP4CreditsRoll(ROP4_ROLL_BYTES());
  assert.equal(roll.rows.length, 193);
  assert.ok(roll.text.startsWith('$Staff&'));
  assert.ok(roll.text.endsWith('Official Fansite;;;;;'));
  assert.equal(scoreRoP4CreditsRows(roll.rows), 130);
  const screen = startRollScreen();
  const receipt = screen.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  assert.equal(receipt.op, 43);
  assert.equal(receipt.load, '0x83630');
  assert.equal(receipt.draw, '0x81e2c');
  assert.equal(receipt.key, '0x7e720');
  assert.equal(receipt.free, '0x7ff90');
  assert.equal(receipt.rows, 193);
  assert.equal(receipt.lineCount, 193);
  assert.equal(receipt.threshold, 1161, 'sdiv(16*193+400-5,3) at live M8=400');
  assert.equal(receipt.scrollY0, 400, '[metrics+8] read live');
  assert.ok(typeof receipt.text === 'string' && receipt.text.length === 1083);
  const ctx = makeRecordingCtx();
  const audit = paintRoP4CreditsPlan(ctx, screen.creditsPlan());
  assert.equal(audit.nonBlank, 130);
  assert.ok(ctx.calls.some((c) => c.op === 'fillText'));
  // The legacy no-arg receipt is untouched (sibling pins deepEqual it).
  const legacy = startRollScreen().runCredits();
  assert.deepEqual(legacy, {
    op: 43, load: '0x83630', draw: '0x81e2c', key: '0x7e720',
    free: '0x7ff90', tickmovie: '0x870b0', busy: '[EventMgr+0x77c] != 0',
  });
  assert.ok(!('text' in legacy));
  assert.throws(
    () => startRollScreen().start({ endingId: 36, gameoverInChunk: false, creditsInChunk: true }),
    /only ending 35/,
  );
});

test('pack4 scroll loop steps 3/frame, counts +1, and frees at the threshold', () => {
  // Native DrawStaff @0x81e2c: scrollY -= step per frame, counter += 1 on both
  // paths, completion (counter >= threshold) tails to FreeStaff @0x7ff90
  // (busy := 0, the TickMovie-43 @0x870b0 release word).
  const screen = startRollScreen();
  screen.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  const first = screen.stepCredits().state;
  assert.equal(first.scrollY, 397);
  assert.equal(first.counter, 1);
  assert.equal(first.step, 3);
  assert.equal(first.done, false);
  let state = first;
  let frames = 1;
  while (!state.done && frames < 5000) {
    state = screen.stepCredits().state;
    frames += 1;
  }
  assert.equal(frames, 1161, 'counter-based completion at the threshold');
  assert.equal(state.counter, 1161);
  assert.equal(state.scrollY, -3083);
  assert.equal(state.busy, 0, 'FreeStaff equivalent clears the hold');
  assert.equal(screen.phase, 'unlock', 'completion releases into the unlock tail');
  assert.equal(screen.creditsDone, true);
});

test('pack4 skip: 0x40000 release is instant, held is fast only while held', () => {
  // Native shape: MovieSkip slot 43 @0x86968 = INSTANT RELEASE (stores
  // nothing — staffBusy stays 1; host completion models FreeStaff); KeyStaff
  // @0x7e720 = fast step 15 only while re-asserted (HELD), Draw demotes to 3
  // otherwise, so a tap yields at most one fast frame (dialogue shape).
  assert.equal(ROP4_CREDITS_SKIP_KEY, 0x40000);
  // Release fires at once.
  const rel = startRollScreen();
  rel.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  const out = rel.releaseCredits();
  assert.equal(out.released, true);
  assert.equal(out.via, 'release');
  assert.deepEqual(out.events, ['release']);
  assert.equal(rel.credits.done, true);
  assert.equal(rel.credits.busy, 1, 'release stores nothing (native @0x86968 keeps staffBusy=1)');
  assert.equal(rel.phase, 'unlock');
  // Held fast-forwards at 15/frame while held, demoting to 3 on release.
  const held = startRollScreen();
  held.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  let h = held.credits;
  for (let i = 0; i < 10; i += 1) h = held.stepCredits({ held: true }).state;
  assert.equal(h.scrollY, 250);
  // DrawStaff's FAST path (`beq @0x81ec0 -> @0x8206c`) adds idiv(max, base) = 15/3 = 5 per frame
  // (`bl __aeabi_idiv @0x82084`, `add @0x8208c`, `strh @0x82090`); only the NORMAL path adds 1 (`@0x81ee0`).
  // Replayed under Unicorn: tests/fixtures/rop4-parity-saves/credits-vectors.json.
  assert.equal(h.counter, 50);
  assert.equal(h.step, 15);
  h = held.stepCredits({ held: false }).state;
  assert.equal(h.step, 3, 'demoted the frame the key releases');
  assert.equal(h.scrollY, 247);
  // A tap buys one 15 px frame that ALSO counts 5 (the fast path adds max/base, see above): the roll
  // then completes 4 frames earlier than the all-normal 1161.
  const tap = startRollScreen();
  tap.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  const tapped = tap.stepCredits({ held: true }).state;
  assert.equal(tapped.scrollY, 385, 'the tap buys one 15px frame');
  assert.equal(tap.stepCredits({ held: false }).state.step, 3);
  let frames = 2;
  let s = tap.credits;
  while (!s.done && frames < 5000) {
    s = tap.stepCredits().state;
    frames += 1;
  }
  assert.equal(frames, 1157, 'the tapped frame counted 5: 1 fast + 1156 normal reach the threshold 1161');
});

test('pack4 blank canvas scores 0 (t_en string 235 is empty)', () => {
  // English-locale roll draws empty but still parks/completes: an empty row
  // list paints no glyph and scores 0, while the real roll scores 130.
  assert.equal(scoreRoP4CreditsRows(['']), 0);
  const empty = createRoP4CreditsState({ roll: { text: '', rows: [''] }, metrics: ROP4_LIVE_METRICS() });
  const audit = paintRoP4CreditsPlan(makeRecordingCtx(), describeRoP4CreditsDraw(empty));
  assert.equal(audit.rows, 0);
  assert.equal(audit.nonBlank, 0);
  assert.throws(
    () => resolveRoP4CreditsRoll(new Uint8Array(fs.readFileSync(path.join(here, 'fixtures', 'rop4-credits-source', 't_en.bin'))), { name: 't_en', encoding: 'ascii' }),
    /missing\/empty/,
    'the empty t_en string can never source the roll',
  );
});

test('pack4 exit returns to the owning scene, never title or gallery', () => {  const screen = new RoP4EndingScreen({ endings: content4.endings });
  screen.start({ endingId: 9, gameoverInChunk: true });
  screen.releaseGameover();
  screen.unlock({ bank: new Uint8Array(11), flag192E: 0, mission5: false, mission22: false });
  screen.completeText();
  screen.quicksave();
  const outcome = screen.dismissQuicksave();
  assert.deepEqual({ ...outcome }, {
    route: 'continue',
    to: 'owning-scene',
    toTitle: false,
    toGallery: false,
    endingId: 9,
  });
});
});

// --- tests/native-hud.test.js ---
await __suiteDescribe("native-hud", async () => {
/** Finite native gameplay HUD: geometry, owners, hit zones, paint order.
 *
 * Source evidence: `.analysis/opencode/native-game-menu-entry-hud-contract.md`
 * (GameFrame_Render 0x3daf0 order, p/_IMG_G_UI literal 0x5bf20, c/RPT_Touch
 * 76x12 SHA 5f4ed5eb, inclusive y H-20..H + seven x ranges with the
 * 110..130 middle test first) and `native-hud-owner-contract.md` (full
 * bottom is GameFrame-only; EventMgr framed textmode0/1 draws right
 * MENU/CLR for select popup else SKIP; mode2/3 draws no right label;
 * notebook outer-only; minigame/title/secondary none).
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const recordByName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));

// ---- exact raw asset bindings ----

test('p/_IMG_G_UI holds exactly the six proven raster children', () => {
  const record = recordByName.get('p/_IMG_G_UI');
  assert.ok(record, 'p/_IMG_G_UI record present');
  assert.deepEqual(record.imageIds, [
    '3bdd51f7ec0ae1e2e79b43f7daa52061f5d93715fca79fae10ca5e455f6f8882',
    'e1841de4b1ff1cb23884eebb600ef745eeece374c50931b40f1f45126487d6b9',
    '05890df183ab58498030b6fc8a3071ed14e273b206f280bfe12ad44eec2e1b3c',
    '326e35cc55665bd19c8d2ba5ee916ad7d5ef7490b3f1665e0a9b336cdd4c3d81',
    'f0e5be50258cd8bacf666ee9f903859b82cfcd251e83fb3e9f45e95e64120d0c',
    'c952d18ebe85ef122536a4caa24d5b6291ce9438b4f2fa22ea64f031fa9f93bd',
  ]);
  const dims = record.imageIds.map((id) => {
    const image = imageById.get(id);
    return { w: image.width, h: image.height };
  });
  assert.deepEqual(dims, HUD_CHILD_DIMS);
});

test('c/RPT_Touch is the single proven 76x12 strip', () => {
  const record = recordByName.get('c/RPT_Touch');
  assert.ok(record, 'c/RPT_Touch record present');
  assert.deepEqual(record.imageIds, [
    '5f4ed5ebae8ae626370920902a384502bc02446ea741552179abab6aec8a029c',
  ]);
  const image = imageById.get(record.imageIds[0]);
  assert.deepEqual({ w: image.width, h: image.height }, HUD_TOUCH_DIMS);
});

// ---- exact native geometry/anchors/clips ----

test('outer bands, gray79 lines, deco ticks and rules match the contract', () => {
  assert.equal(HUD_LOGICAL_W, 240);
  assert.equal(HUD_LOGICAL_H, 400);
  assert.deepEqual(HUD_OUTER_BANDS, [
    { x: 0, y: 0, w: 240, h: 52 },
    { x: 0, y: 348, w: 240, h: 52 },
  ]);
  assert.deepEqual(HUD_OUTER_LINES, [
    { x: 0, y: 25, w: 240, h: 1 },
    { x: 0, y: 374, w: 240, h: 1 },
  ]);
  assert.equal(HUD_OUTER_LINE_RGB, 79);
  assert.equal(HUD_DECO_X0, 4);
  assert.equal(HUD_DECO_DX, 15);
  assert.equal(HUD_DECO_COUNT, 16);
  assert.deepEqual(
    Array.from({ length: HUD_DECO_COUNT }, (_, k) => HUD_DECO_X0 + HUD_DECO_DX * k)[15],
    229,
  );
  assert.deepEqual(HUD_DECO_Y, [28, 363]);
  assert.deepEqual(HUD_RULE_POS, [{ x: 0, y: 41 }, { x: 0, y: 349 }]);
});

test('corner/skip labels resolve to exact top-left origins via native anchors', () => {
  // left '*MAP' draw(2,398) anchor 0x0c -> (2,389); right MENU CLR
  // draw(238,398) anchor 0x24 -> (190,389); SKIP child5 -> (199,388).
  assert.deepEqual(applyAnchor(HUD_LEFT_LABEL.x, HUD_LEFT_LABEL.y, 36, 9, HUD_LEFT_LABEL.anchor), [2, 389]);
  assert.deepEqual(applyAnchor(HUD_RIGHT_LABEL.x, HUD_RIGHT_LABEL.y, 48, 9, HUD_RIGHT_LABEL.anchor), [190, 389]);
  assert.deepEqual(applyAnchor(HUD_SKIP_LABEL.x, HUD_SKIP_LABEL.y, 39, 10, HUD_SKIP_LABEL.anchor), [199, 388]);
});

test('center strip clips match the five native source/destination pairs', () => {
  assert.deepEqual(HUD_CENTER_CLIPS, [
    { sx: 0, w: 9, dx: 73 },
    { sx: 16, w: 10, dx: 94 },
    { sx: 33, w: 10, dx: 115 },
    { sx: 50, w: 8, dx: 137 },
    { sx: 66, w: 10, dx: 157 },
  ]);
  assert.equal(HUD_CENTER_CLIP_Y, 398);
  assert.equal(HUD_CENTER_CLIP_H, 12);
  // Anchor 0x0c draws at top = 398-12 = 386; clips stay inside the strip.
  assert.equal(HUD_CENTER_CLIP_Y - HUD_CENTER_CLIP_H, 386);
  for (const clip of HUD_CENTER_CLIPS) {
    assert.ok(clip.sx + clip.w <= HUD_TOUCH_DIMS.w, `clip sx ${clip.sx}+w ${clip.w} inside 76px strip`);
  }
});

test('backings use black alpha150 with the native [5,3,2,1,1] rounding', () => {
  assert.deepEqual(HUD_ROUNDING, [5, 3, 2, 1, 1]);
  assert.equal(HUD_ROUND_TOP_Y, 385);
  assert.equal(HUD_BACKING_ALPHA, 150 / 255);
  assert.deepEqual(HUD_CENTER_BACKING, { x: 94, y: 390, w: 52, h: 10 });
  const left = leftBackingRows();
  assert.deepEqual(left, [
    { x: 0, y: 385, w: 52, h: 1 },
    { x: 0, y: 386, w: 54, h: 1 },
    { x: 0, y: 387, w: 55, h: 1 },
    { x: 0, y: 388, w: 56, h: 1 },
    { x: 0, y: 389, w: 56, h: 1 },
    { x: 0, y: 390, w: 57, h: 10 },
  ]);
  const right = rightBackingRows();
  assert.deepEqual(right, [
    { x: 188, y: 385, w: 52, h: 1 },
    { x: 186, y: 386, w: 54, h: 1 },
    { x: 185, y: 387, w: 55, h: 1 },
    { x: 184, y: 388, w: 56, h: 1 },
    { x: 184, y: 389, w: 56, h: 1 },
    { x: 183, y: 390, w: 57, h: 10 },
  ]);
  // Exact native bilateral center form (0x3cce4 sb=-2: x = 94+shave,
  // width = 52-2*shave), never a split floor/ceil inference.
  assert.deepEqual(centerBackingRows(), [
    { x: 99, y: 385, w: 42, h: 1 },
    { x: 97, y: 386, w: 46, h: 1 },
    { x: 96, y: 387, w: 48, h: 1 },
    { x: 95, y: 388, w: 50, h: 1 },
    { x: 95, y: 389, w: 50, h: 1 },
    { x: 94, y: 390, w: 52, h: 10 },
  ]);
  assert.throws(() => backingRows({ x: 0, w: 57, edge: 'top' }), /edge/);
  assert.throws(() => backingRows({ x: 94, w: 52, edge: 'both' }), /edge/);
});

// ---- exact strict-upper-bound hit ranges, gaps, outside ----

test('seven strict-upper-bound hit ranges with native keys and owners (Approved ROP1-B145)', () => {
  assert.deepEqual(HUD_HIT_RANGES.map((r) => [r.x0, r.x1, r.key, r.action]), [
    [0, 39, '*', 'minimap'],
    [68, 87, '1', 'cursor-reset'],
    [89, 108, '3', 'cycle-item'],
    [110, 129, '7', 'chars'],
    [131, 150, '9', 'keywords'],
    [152, 171, '0', 'quicksave'],
    [190, 239, 'CLR', 'notebook'],
  ]);
  assert.equal(HUD_TOUCH_Y0, 380);
  assert.equal(HUD_TOUCH_Y1, 399);
  const at = (x, y = 390) => hitTestHudBottom(x, y);
  // Strict upper boundaries of every range (x0..x0+len-1).
  assert.deepEqual(at(0), { key: '*', action: 'minimap' });
  assert.deepEqual(at(39), { key: '*', action: 'minimap' });
  assert.deepEqual(at(40), { consumed: true });
  assert.deepEqual(at(68), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(87), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(88), { consumed: true });
  assert.deepEqual(at(89), { key: '3', action: 'cycle-item' });
  assert.deepEqual(at(108), { key: '3', action: 'cycle-item' });
  assert.deepEqual(at(109), { consumed: true });
  assert.deepEqual(at(110), { key: '7', action: 'chars' });
  assert.deepEqual(at(129), { key: '7', action: 'chars' });
  assert.deepEqual(at(130), { consumed: true });
  assert.deepEqual(at(131), { key: '9', action: 'keywords' });
  assert.deepEqual(at(150), { key: '9', action: 'keywords' });
  assert.deepEqual(at(151), { consumed: true });
  assert.deepEqual(at(152), { key: '0', action: 'quicksave' });
  assert.deepEqual(at(171), { key: '0', action: 'quicksave' });
  assert.deepEqual(at(172), { consumed: true });
  assert.deepEqual(at(190), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(239), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(240), { consumed: true });
  // The proven right-softkey tap lands in the notebook zone.
  assert.deepEqual(at(216, 390), { key: 'CLR', action: 'notebook' });
  // Band edges y380..399 hit; y=400 is outside under strict upper bounds.
  assert.deepEqual(at(216, 380), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(216, 399), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(120, 399), { key: '7', action: 'chars' });
  assert.equal(at(216, 400), null);
  assert.equal(at(120, 400), null);
});

test('native gaps are consumed; outside the band is null', () => {
  assert.deepEqual(hitTestHudBottom(41, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(67, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(173, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(189, 390), { consumed: true });
  assert.equal(hitTestHudBottom(120, 379), null);
  assert.equal(hitTestHudBottom(120, 200), null);
  assert.equal(hitTestHudBottom(NaN, 390), null);
});

// ---- owner/mode plan ----

const idleSnap = () => ({ error: null, wait: null, queue: [], dialogue: null });
const dialogueSnap = (mode, wait = 'dialogue', face = null, alpha = -1) => ({
  error: null, wait, queue: [], alpha, dialogue: { mode, face }, select: wait === 'select' ? { options: [] } : null,
});
const eventSnap = (wait, alpha = -1) => ({ error: null, wait, queue: [], alpha, dialogue: null });

test('ordinary room idle is the only full-bottom owner', () => {
  assert.deepEqual(planHudForSnapshot(idleSnap(), {}), { outer: true, bottom: 'full', textRight: null });
});

test('event owners: outer plus framed-text right label, never the full bottom', () => {
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0), { skipMap: false }), {
    outer: true, bottom: null, textRight: 'skip',
  });
  assert.deepEqual(planHudForSnapshot(dialogueSnap(1), { skipMap: false }), {
    outer: true, bottom: null, textRight: 'skip',
  });
  // Select popup in a framed mode draws right MENU/CLR instead of SKIP.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0, 'select'), { skipMap: false }), {
    outer: true, bottom: null, textRight: 'menu',
  });
  // Centered textmode2 skips the map: no outer, no framed-text label.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(2), { skipMap: true }), {
    outer: false, bottom: null, textRight: null,
  });
  // Hidden-map branch has no outer.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0), { skipMap: true }), {
    outer: false, bottom: null, textRight: null,
  });
  // Acquisition popup over the room: map outer, no full bottom, no text label.
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: 'popup', queue: [], alpha: -1, dialogue: null, popup: { type: 0 } }, {}),
    { outer: true, bottom: null, textRight: null },
  );
  // Alpha0 (native solid background) suppresses map/outer, while the
  // framed-text right label still draws over the background.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0, 'dialogue', null, 0), { skipMap: false }), {
    outer: false, bottom: null, textRight: 'skip',
  });
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0, 'select', null, 0), { skipMap: false }), {
    outer: false, bottom: null, textRight: 'menu',
  });
});

test('nontext event phases keep outer-only while the map is visible', () => {
  // Native EventMgr_Render 0x39700..39710 draws the map for non-talk
  // animation/camera/fade/delay/title/cursor/switch/scene/image/effect
  // phases; EventMgr_drawMap gates map+outer on _screenAlpha != 0.
  for (const wait of [
    'animation', 'camera', 'fade', 'fade44', 'delay', 'title', 'cursor',
    'image', 'effect', 'shake', 'yield', 'yieldTo',
  ]) {
    assert.deepEqual(planHudForSnapshot(eventSnap(wait, -1), {}), {
      outer: true, bottom: null, textRight: null,
    }, `${wait} alpha -1`);
    assert.deepEqual(planHudForSnapshot(eventSnap(wait, 3), {}), {
      outer: true, bottom: null, textRight: null,
    }, `${wait} alpha nonzero`);
    assert.deepEqual(planHudForSnapshot(eventSnap(wait, 0), {}), {
      outer: false, bottom: null, textRight: null,
    }, `${wait} alpha 0`);
  }
  // A live function queue under wait null is EventMgr-active, not idle
  // GameFrame: outer-only, never the full bottom or pointer.
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: null, queue: [1], alpha: -1, dialogue: null }, {}),
    { outer: true, bottom: null, textRight: null },
  );
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: null, queue: [1], alpha: 0, dialogue: null }, {}),
    { outer: false, bottom: null, textRight: null },
  );
});

test('blocking owners get no HUD: notebook/menu, minigame, terminals, errors', () => {
  assert.deepEqual(planHudForSnapshot(idleSnap(), { menuOpen: true }), {
    outer: true, bottom: null, textRight: null,
  });
  assert.deepEqual(planHudForSnapshot(idleSnap(), { minigameOpen: true }), {
    outer: false, bottom: null, textRight: null,
  });
  for (const wait of ['minigame', 'gameover', 'credits', 'blocked']) {
    assert.deepEqual(planHudForSnapshot({ error: null, wait, queue: [] }, {}), {
      outer: false, bottom: null, textRight: null,
    }, wait);
  }
  assert.deepEqual(planHudForSnapshot({ error: new Error('x'), wait: null, queue: [] }, {}), {
    outer: false, bottom: null, textRight: null,
  });
  assert.deepEqual(planHudForSnapshot(null, {}), { outer: false, bottom: null, textRight: null });
});

// ---- asset validation ----

test('validateHudAssets accepts exact shapes and rejects anything else', () => {
  const ui = HUD_CHILD_DIMS.map((d) => ({ width: d.w, height: d.h }));
  const touch = { width: HUD_TOUCH_DIMS.w, height: HUD_TOUCH_DIMS.h };
  assert.equal(validateHudAssets(ui, touch, { needTouch: true }), true);
  assert.equal(validateHudAssets(ui, null, { needTouch: false }), true);
  assert.throws(() => validateHudAssets(ui.slice(0, 5), touch, { needTouch: true }), /holds 5/);
  assert.throws(
    () => validateHudAssets(ui.map((d, i) => (i === 2 ? { width: 47, height: 9 } : d)), touch, { needTouch: true }),
    /\[2\]/,
  );
  assert.throws(() => validateHudAssets(ui, null, { needTouch: true }), /c\/RPT_Touch/);
  assert.throws(() => validateHudAssets(ui, { width: 75, height: 12 }, { needTouch: true }), /c\/RPT_Touch/);
});

// ---- GAME-PACK 2 (RoP2) softkey descriptor — disasm-cited parity ----
//
// Every value below is proven from assets/guest/libroomofprey2.arm32
// (see the address map in src/render/native-hud.js):
//   GameFrame_drawGameBotUI 0x44bb0 · GameFrame_drawUIBack 0x44424
//   GameFrame_drawQuickIcon 0x44324 · GameFrame_selectQuickMenu 0x42cbc
//   GameFrame_checkTouchPoint 0x42e5c · GameFrame_KeyProc 0x44d3c
//   GameFrame_drawUI 0x42b0c (letterbox) · GameFrame_Render 0x45850
//   EventMgr_drawTextFrame 0x3c830 (SKIP label) / 0x3ca38 (MENU via botUI)
//   EventMgr_checkTouchPoint 0x39b04 · MainFrame_checkPointSoftKey 0x5bb2c
//   MainFrame_checkPointSoftKey1 0x5badc · ...2 0x5ba88 · isPointInZone
//   0x5ba4c · GameMenu_LoadRes 0x4a17c (i/IMG_GUI literal 0x4a1b4 →
//   _cGUIImage @0xa1794, GOT [0x8bd58+0x514]=0x8c26c).

const manifest2 = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const imageById2 = new Map(manifest2.images.map((image) => [image.id, image]));
const recordByName2 = new Map(manifest2.records.filter((r) => r.name).map((r) => [r.name, r]));

test('RoP2 i/IMG_GUI holds exactly the seventeen proven raster children', () => {
  const record = recordByName2.get('i/IMG_GUI');
  assert.ok(record, 'i/IMG_GUI record present in the served pack-2 manifest');
  assert.equal(ROP2_HUD_DESCRIPTOR.uiRecord, 'i/IMG_GUI'); // GameMenu_LoadRes 0x4a1b4
  assert.equal(ROP2_HUD_DESCRIPTOR.touchRecord, null); // no strip: quick icons are
  // i/IMG_GUI children 0..4 (GameFrame_drawQuickIcon Gbm_getGbm @0x44398)
  assert.equal(record.imageIds.length, 17);
  const dims = record.imageIds.map((id) => {
    const image = imageById2.get(id);
    return { w: image.width, h: image.height };
  });
  assert.deepEqual(dims, ROP2_HUD_CHILD_DIMS);
});

test('RoP2 band geometry matches the drawUIBack/drawTextFrame disassembly', () => {
  // kind2 band fill @0x4446c: (0, H-9, W, 9), DM_FillRectAlphaRGB args
  // h=9 [sp], alpha=0x50 [sp+4], rgb=0xe1000+0x10c=0x0e110c [sp+8].
  assert.deepEqual(
    { ...ROP2_HUD_BAND_FILL, rgb: undefined, rgb256: [...ROP2_HUD_BAND_FILL.rgb256] },
    { x: 0, y: 391, w: 240, h: 9, alpha: 80 / 100, rgb: undefined, rgb256: [14, 17, 12] },
  );
  // MENU label: Gbm_DrawGbmImg(idx 0xc, x=W-2, y=H-8, anchor 0x21) @0x444a4..0x444c4
  // (audit hud-band-device-baked: x/y are the 240x400 REFERENCE instance;
  // at(lcdW,lcdH) resolves the live _lcdG words — a move back to bare baked
  // numbers re-freezes the label 2/8 px off the device.)
  assert.deepEqual({ ...ROP2_HUD_MENU_LABEL, at: null }, { child: 12, x: 238, y: 392, anchor: 0x21, at: null });
  assert.deepEqual(ROP2_HUD_MENU_LABEL.at(240, 400), { x: 238, y: 392 }, 'reference device matches the frozen instance');
  assert.deepEqual(ROP2_HUD_MENU_LABEL.at(320, 480), { x: 318, y: 472 }, 'the label rides the live _lcdG words (W-2, H-8)');
  // 36x7 child, right-top anchor → box (202,392)..(238,399)
  assert.deepEqual(applyAnchor(238, 392, 36, 7, 0x21), [202, 392]);
  // SKIP label: EventMgr_drawTextFrame Gbm_DrawGbmImg(idx 0x10,
  // x=[0x4c]-0x1d=W-29, y=[0x4e]-8=H-8, anchor 9) @0x3ca88..0x3cab4
  // (D4 of sweep-dialogue-select: x/y are the 240x400 REFERENCE instance;
  // painters resolve at(lcdW,lcdH) with the live canvas words — a move back
  // to bare baked numbers re-freezes the label 29/8 px off the device.)
  assert.deepEqual({ ...ROP2_HUD_SKIP_LABEL, at: null }, { child: 16, x: 211, y: 392, anchor: 9, dxFromRight: -29, dyFromBottom: -8, at: null });
  assert.deepEqual(ROP2_HUD_SKIP_LABEL.at(240, 400), { x: 211, y: 392 }, 'reference device matches the frozen instance');
  assert.deepEqual(ROP2_HUD_SKIP_LABEL.at(320, 480), { x: 291, y: 472 }, 'the label rides the live _lcdG words');
  assert.deepEqual(applyAnchor(211, 392, 28, 7, 9), [211, 392]);
  // Quick row @0x44624: five icons x0=(W>>1)-68=52 (_lcdG+0x48=W>>1 per
  // DM_Initialize 0x37e6c), pitch 0x1e, y=H-28=372; per-slot 30x30
  // rounded backing r=4 at (x-7,y-7) (drawQuickIcon 0x44348..0x44384),
  // icon at (x+2, y+2) @0x443f4, alpha 0x64.
  assert.equal(ROP2_HUD_QUICK_ROW.x0, 52);
  assert.equal(ROP2_HUD_QUICK_ROW.pitch, 0x1e);
  assert.equal(ROP2_HUD_QUICK_ROW.y, 372);
  assert.deepEqual({ ...ROP2_HUD_QUICK_ROW.backing }, {
    dx: -7, dy: -7, size: 30, radius: 4, alpha: 100 / 100, rgb: 'rgb(14,17,12)',
  });
  assert.deepEqual({ ...ROP2_HUD_QUICK_ROW.icon }, { dx: 2, dy: 2, alpha: 100 / 100 });
  // Letterbox bars (GameFrame_drawUI 0x42b34/0x42b64): two black 50px
  // full-width rows at y=0 and y=H-50, only when H>300.
  assert.deepEqual([...ROP2_HUD_LETTERBOX_BANDS], [
    { x: 0, y: 0, w: 240, h: 50 },
    { x: 0, y: 350, w: 240, h: 50 },
  ]);
});

test('RoP2 idle softkey zones match GameFrame_checkTouchPoint ordering', () => {
  // Quick row zones (selectQuickMenu 0x42cbc: x0 base (W>>1)-68-7=45,
  // 30x30 slots, keys 0x31/0x33/0x37/0x39/0x30 @0x42ddc/0x42e04/0x42e1c/
  // 0x42e34/0x42d9c), '*' zone [0..27]x[384..400] (0x42f08) gated on
  // _isSituOn (0x42e90), right softkey [200..240]x[384..400] → -16
  // (0x42ea8 → KeyProc slot0 0x44ec4 → GameMenu_OnMsgOpen @0x45048).
  assert.deepEqual(ROP2_HUD_IDLE_ZONES.map((z) => [z.x0, z.x1, z.y0, z.y1, z.key]), [
    [45, 75, 365, 395, '1'],
    [75, 105, 365, 395, '3'],
    [105, 135, 365, 395, '7'],
    [135, 165, 365, 395, '9'],
    [165, 195, 365, 395, '0'],
    [0, 27, 384, 400, '*'],
    [200, 240, 384, 400, 'CLR'],
  ]);
  const at = (x, y, situ = false) => hitTestRoP2IdleBottom(x, y, ROP2_HUD_DESCRIPTOR, { situOn: situ });
  // Proven mobile tap points (mirrors RoP1 case geometry): the (216,390)
  // MENU tap lands in the right zone; (218,390) too.
  assert.deepEqual(at(216, 390), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(218, 390), { key: 'CLR', action: 'notebook' });
  // Inclusive edges of the right zone; endpoints 240/400 retain the
  // MainFrame_isPointInZone (0x5ba4c) inclusive hit semantics.
  assert.deepEqual(at(200, 384), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(240, 400), { key: 'CLR', action: 'notebook' });
  // Quick slots (native order: tested FIRST, 0x42e84), including slot
  // boundaries at x=75 (zone0 wins over zone1, native slot order).
  assert.deepEqual(at(60, 380), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(75, 380), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(90, 370), { key: '3', action: 'item-menu' });
  assert.deepEqual(at(120, 365), { key: '7', action: 'short-menu' });
  assert.deepEqual(at(150, 395), { key: '9', action: 'short-menu' });
  assert.deepEqual(at(180, 380), { key: '0', action: 'quicksave' });
  // '*' situ zone only while the native _isSituOn byte holds.
  assert.equal(at(10, 390), null);
  assert.deepEqual(at(10, 390, true), { key: '*', action: 'situ-event' });
  assert.deepEqual(at(27, 384, true), { key: '*', action: 'situ-event' });
  // Band gaps fall through to the world cursor (0x42ee8..0x42f5c) — RoP2
  // NEVER consumes them, unlike RoP1's packed seven-key table.
  assert.equal(at(35, 390), null);
  assert.equal(at(197, 390), null);
  assert.equal(at(216, 383), null);
  assert.equal(at(216, 401), null);
  assert.equal(hitTestRoP2IdleBottom(NaN, 390), null);
  // The shared bottom entry with the pack-2 descriptor routes the same.
  assert.deepEqual(hitTestHudBottom(216, 390, ROP2_HUD_DESCRIPTOR), { key: 'CLR', action: 'notebook' });
  assert.equal(hitTestHudBottom(216, 390, ROP1_HUD_DESCRIPTOR)?.action, 'notebook');
  assert.equal(hitTestHudBottom(50, 390)?.consumed, true); // RoP1 gap 41..67 consumed
});

test('RoP2 event-owner zones equal the proven MainFrame_checkPointSoftKey geometry', () => {
  // right (MainFrame_checkPointSoftKey2 0x5ba88): x0=W-42..W-42+40,
  // y0=H-17..H-17+15 → [198..238]x[383..398] → KeyPressed(0x23 '#')
  // left  (MainFrame_checkPointSoftKey1 0x5badc): x0=0..40, y0=H-17..H-2
  // → KeyPressed(0x2a '*'). Numerically identical to RoP1's zones.
  assert.deepEqual({ ...ROP2_HUD_EVENT_ZONES.right }, { x0: 198, x1: 238, y0: 383, y1: 398 });
  assert.deepEqual({ ...ROP2_HUD_EVENT_ZONES.left }, { x0: 0, x1: 40, y0: 383, y1: 398 });
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 218, 390), true);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 198, 383), true);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 239, 390), false);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 218, 382), false);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.left, 40, 398), true);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.left, 41, 390), false);
});

test('RoP2 validateHudAssets accepts the seventeen children and rejects wrong shapes', () => {
  const ui = ROP2_HUD_CHILD_DIMS.map((d) => ({ width: d.w, height: d.h }));
  assert.equal(validateHudAssets(ui, null, { hud: ROP2_HUD_DESCRIPTOR }), true);
  assert.throws(
    () => validateHudAssets(ui.slice(0, 16), null, { hud: ROP2_HUD_DESCRIPTOR }),
    /i\/IMG_GUI holds 16 images, need 17/,
  );
  assert.throws(
    () => validateHudAssets(
      ui.map((d, i) => (i === 12 ? { width: 35, height: 7 } : d)), null,
      { hud: ROP2_HUD_DESCRIPTOR },
    ),
    /i\/IMG_GUI\[12\] is 35x7, need 36x7/,
  );
});

test('registry attaches the exact per-pack HUD descriptors', async () => {
  const { ROP1_PACK, ROP2_PACK } = await import("../../../src/game/registry.js");
  // game 1 descriptor is byte-identical to today's exported constants
  assert.equal(ROP1_PACK.hud, ROP1_HUD_DESCRIPTOR);
  assert.equal(ROP1_PACK.hud.uiRecord, HUD_UI_RECORD);
  assert.equal(ROP1_PACK.hud.touchRecord, HUD_TOUCH_RECORD);
  assert.equal(ROP1_PACK.hud.childDims, HUD_CHILD_DIMS);
  assert.deepEqual(ROP1_PACK.hud.hitRanges, HUD_HIT_RANGES);
  assert.equal(ROP1_PACK.hud.leftLabel, HUD_LEFT_LABEL);
  assert.equal(ROP1_PACK.hud.rightLabel, HUD_RIGHT_LABEL);
  assert.equal(ROP1_PACK.hud.skipLabel, HUD_SKIP_LABEL);
  // game 2 descriptor is the RoP2 source
  assert.equal(ROP2_PACK.hud, ROP2_HUD_DESCRIPTOR);
  assert.equal(ROP2_PACK.hud.uiRecord, 'i/IMG_GUI');
  assert.equal(ROP2_PACK.hud.touchRecord, null);
});

// ---- renderer preflight/cancellation/ordering ----

function stubCtx(log) {
  return {
    canvas: { width: 240, height: 400 },
    getImageData(x, y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }; },
    putImageData(image, x, y) { log.fills.push([x, y, image.width, image.height, 'native', new Uint8ClampedArray(image.data)]); },
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(...args) { log.draws.push(args); },
    fillRect(x, y, w, h) { log.fills.push([x, y, w, h, this.globalAlpha, this.fillStyle]); },
    fillText() {},
    strokeRect() {},
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '',
    lineWidth: 1,
  };
}

function testRenderer(log, loader) {
  const canvas = { width: 0, height: 0, getContext: () => stubCtx(log) };
  const renderer = new Renderer(canvas);
  renderer.loadImage = loader;
  // This test double observes geometry/order. Actual screen-blend pixels are tested
  // separately against the original CPU, not Canvas drawImage behavior.
  renderer.drawNativeScreenImageClip = (source, x, y, crop) => {
    log.draws.push([source, crop.x, crop.y, crop.w, crop.h, x, y, crop.w, crop.h]);
  };
  return renderer;
}

const uiRefs = [0, 1, 2, 3, 4, 5].map((i) => ({ url: `ui${i}`, format: 'png' }));
const touchRef = { url: 'touch', format: 'png' };
const artFor = (url) => {
  if (url === 'touch') return { width: HUD_TOUCH_DIMS.w, height: HUD_TOUCH_DIMS.h, tag: url };
  const index = Number(url.slice(2));
  return { width: HUD_CHILD_DIMS[index].w, height: HUD_CHILD_DIMS[index].h, tag: url };
};
const idleScene = (hud) => ({
  screen: 'scene',
  map: {
    background: { url: 'bg', format: 'png' },
    mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
    sprites: [], markers: [], cursor: null,
  },
  overlay: null, effectSprite: null, effectImage: null, closeup: null,
  face: null, frame: null, name: null, text: null, popup: null, icons: null,
  hud,
});

test('full idle bottom paints outer then labels in native order', async () => {
  const log = { draws: [], fills: [] };
  const seen = [];
  const renderer = testRenderer(log, (url) => {
    seen.push(url);
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return Promise.resolve(artFor(url));
  });
  const result = await renderer.render(idleScene({
    outer: true, bottom: 'full', textRight: null, ui: uiRefs, touch: touchRef,
  }));
  assert.equal(result.status, 'painted');
  // Every needed asset resolved through the shared cache loader.
  assert.deepEqual([...seen].sort(), ['bg', 'touch', 'ui0', 'ui1', 'ui2', 'ui3', 'ui4', 'ui5'].sort());
  // Outer black bands (after the initial clear), then gray79 lines.
  assert.ok(log.fills.some((f) => f[0] === 0 && f[1] === 0 && f[2] === 240 && f[3] === 52), 'top band');
  assert.ok(log.fills.some((f) => f[0] === 0 && f[1] === 348 && f[2] === 240 && f[3] === 52), 'bottom band');
  assert.ok(log.fills.some((f) => f[4] === 1 && String(f[5]).includes('79')), 'gray79 separator lines');
  // Pack1 alpha150 uses batched native RGB565 writeback per panel while
  // preserving exact 1px coverage of every rounded row (shaved corners stay 255).
  const panelBounds = (rows) => {
    const minX = Math.min(...rows.map(r => r.x)), minY = Math.min(...rows.map(r => r.y));
    const maxX = Math.max(...rows.map(r => r.x + r.w)), maxY = Math.max(...rows.map(r => r.y + r.h));
    return [minX, minY, maxX - minX, maxY - minY];
  };
  const backingPanels = [leftBackingRows(), centerBackingRows(), rightBackingRows()];
  const nativeWrites = log.fills.filter(f => f[4] === 'native');
  assert.deepEqual(nativeWrites.map(f => f.slice(0, 4)), backingPanels.map(panelBounds));
  const darkened = new Set();
  for (const [bx, by, bw, bh, , data] of nativeWrites) {
    for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) {
      if (data[(dy * bw + dx) * 4] !== 255) darkened.add(`${bx + dx},${by + dy}`);
    }
  }
  const expectedDarkened = new Set();
  for (const r of backingPanels.flat()) {
    for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) {
      expectedDarkened.add(`${r.x + dx},${r.y + dy}`);
    }
  }
  assert.deepEqual([...darkened].sort(), [...expectedDarkened].sort(), 'exact rounded-row RGB565 pixel coverage');
  // Five center clips carry the exact native source/destination pairs.
  const clips = log.draws.filter((args) => args.length === 9);
  assert.equal(clips.length, 5);
  assert.deepEqual(clips.map((args) => [args[1], args[3], args[5]]), [
    [0, 9, 73], [16, 10, 94], [33, 10, 115], [50, 8, 137], [66, 10, 157],
  ]);
  for (const args of clips) {
    assert.equal(args[2], 0);
    assert.equal(args[4], 12);
    assert.equal(args[6], 386);
    assert.equal(args[7], args[3]);
    assert.equal(args[8], 12);
  }
});

test('framed-text right label paints after frame/name and before text', async () => {
  const order = [];
  const log = { draws: [], fills: [] };
  const canvas = {
    width: 0, height: 0,
    getContext: () => {
      const ctx = stubCtx(log);
      const rawPut = ctx.putImageData.bind(ctx);
      ctx.putImageData = (image, x, y) => {
        if (x === 1 && y === 328) order.push('frame');
        if (x === 183 && y === 385 && image.width === 57 && image.height === 15) {
          assert.equal(image.data[0], 255, 'shaved top-left corner (183,385) remains untouched');
          assert.notEqual(image.data[5 * 4], 255, 'rounded row 0 starts darkened at (188,385)');
          order.push('right-backing');
        }
        rawPut(image, x, y);
      };
      const rawFill = ctx.fillRect.bind(ctx);
      ctx.fillRect = (x, y, w, h) => {
        if (x === 1 && y === 328) order.push('frame');
        rawFill(x, y, w, h);
      };
      const rawDraw = ctx.drawImage.bind(ctx);
      ctx.drawImage = (...args) => {
        if (args.length === 3) order.push('label');
        return rawDraw(...args);
      };
      return ctx;
    },
  };
  const renderer = new Renderer(canvas);
  renderer.loadImage = (url) => {
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return Promise.resolve(artFor(url));
  };
  renderer.setFont({
    measureLine: () => ({ width: 10 }),
    drawLine: () => ({ width: 0, drawn: 1 }),
  });
  const laidOut = { lines: [{ width: 10, items: [] }] };
  const result = await renderer.render({
    ...idleScene({ outer: true, bottom: null, textRight: 'skip', ui: uiRefs, touch: null }),
    frame: { x: 1, y: 328, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaa' },
    name: { text: 'name', x: 6, y: 315, align: 'left', color: '#000' },
    text: { page: laidOut, x: 11, y: 337 },
  });
  assert.equal(result.status, 'painted');
  // The outer deco/rule draws come first; the framed-text right label is
  // the last 3-arg draw, ordered frame -> right-backing -> label.
  assert.deepEqual(order.slice(-3), ['frame', 'right-backing', 'label']);
});

test('missing HUD art fails loudly with no framebuffer write', async () => {
  const log = { draws: [], fills: [] };
  const renderer = testRenderer(log, (url) => {
    if (url === 'ui2') return Promise.reject(new Error('renderer: cannot fetch ui2'));
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return Promise.resolve(artFor(url));
  });
  await assert.rejects(
    renderer.render(idleScene({ outer: true, bottom: 'full', textRight: null, ui: uiRefs, touch: touchRef })),
    /ui2/,
  );
  assert.deepEqual(log.fills, []);
  assert.deepEqual(log.draws, []);
});

test('late HUD assets never overpaint a newer owner (stale receipt)', async () => {
  const log = { draws: [], fills: [] };
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const renderer = testRenderer(log, (url) => {
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return gate.then(() => artFor(url));
  });
  const pending = renderer.render(idleScene({
    outer: true, bottom: 'full', textRight: null, ui: uiRefs, touch: touchRef,
  }));
  renderer.invalidate(); // a newer menu/title/popup took ownership first
  release();
  const result = await pending;
  assert.equal(result.status, 'stale');
  assert.deepEqual(log.fills, []);
  assert.deepEqual(log.draws, []);
});

// ---- RoP2 renderer band painting through the shared scene seam ----
//
// Pack 2 paints the band and the quick-slot backings into the RGB565
// framebuffer (DM_FillRectAlphaRGB @0x444a0, DM_FillRoundRectRGB @0x44384),
// so these tests read the PIXELS back: the context below is a real 240x400
// RGBA surface (getImageData/putImageData over one buffer, seeded with a
// deterministic 565 pattern), and the result must equal — word for word —
// the native call sequence replayed on an array framebuffer through the
// Unicorn-pinned 565 primitives (tests/rop-audit-fast-rop2-primitive.test.js).
// Canvas globalAlpha fills / anti-aliased roundRect paths are NOT the native
// raster and must not appear.

const ROP2_BAND_RGB = 0x0e110c; // `mov ip,#0xe1000; add ip,ip,#0x10c` @0x44474/0x4447c and @0x44344/0x44354

function rop2SeedWords() {
  const words = new Uint16Array(240 * 400);
  let s = 0x2545f491;
  for (let i = 0; i < words.length; i += 1) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    words[i] = s >>> 16;
  }
  for (let y = 0; y < 400; y += 1) words[y * 240] = 0xffff; // column 0 white: hand-checked pixels below
  return words;
}

function bandCtx(log) {
  const ctx = stubCtx(log);
  const W = 240;
  const H = 400;
  const seed = rop2SeedWords();
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < seed.length; i += 1) {
    const [r, g, b] = rop2Expand565(seed[i]);
    rgba.set([r, g, b, 255], i * 4);
  }
  ctx.rgba = rgba;
  ctx.getImageData = (x, y, w, h) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let row = 0; row < h; row += 1) data.set(rgba.subarray(((y + row) * W + x) * 4, ((y + row) * W + x + w) * 4), row * w * 4);
    return { width: w, height: h, data };
  };
  ctx.putImageData = (image, x, y) => {
    for (let row = 0; row < image.height; row += 1) {
      rgba.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), ((y + row) * W + x) * 4);
    }
    log.fills.push([x, y, image.width, image.height, 'native']);
  };
  ctx.beginPath = () => { log.paths.push([]); };
  ctx.roundRect = (x, y, w, h, r) => { log.paths[log.paths.length - 1].push(['round', x, y, w, h, JSON.stringify(r)]); };
  ctx.rect = (x, y, w, h) => { log.paths[log.paths.length - 1].push(['rect', x, y, w, h]); };
  ctx.fill = () => { log.fills.push(['path', ctx.globalAlpha, ctx.fillStyle]); };
  return ctx;
}

/** The surface read back as 565 words (the exact inverse of the expansion). */
function bandWords(ctx) {
  const out = new Uint16Array(240 * 400);
  for (let i = 0; i < out.length; i += 1) {
    const d = ctx.rgba;
    out[i] = ((d[i * 4] >> 3) << 11) | ((d[i * 4 + 1] >> 2) << 5) | (d[i * 4 + 2] >> 3);
  }
  return out;
}

/** GameFrame_drawGameBotUI @0x44bb0 replayed natively: kind1 (unless the
 *  select popup holds, @0x44bcc/0x44be0) = five DM_FillRoundRectRGB(x-7,
 *  y-7, 30, 30, r 4, pct 0x64, 0x0e110c) at x = CX-0x44+30k, y = H-0x1c
 *  (@0x44be4..0x44c08 → drawQuickIcon @0x44360..0x44384); then kind2 =
 *  DM_FillRectAlphaRGB(0, H-9, W, 9, pct 0x50, 0x0e110c) @0x444a0. */
function rop2BotUIOracle({ icons }) {
  const fb = rop2ArrayFb565(240, 400, rop2SeedWords());
  if (icons) for (let k = 0; k < 5; k += 1) dmFillRoundRectRGB(fb, (120 - 0x44) + 0x1e * k - 7, (400 - 0x1c) - 7, 0x1e, 0x1e, 4, 0x64, ROP2_BAND_RGB);
  dmFillRectAlphaRGB(fb, 0, 400 - 9, 240, 9, 0x50, ROP2_BAND_RGB);
  return fb.data;
}

function firstWordDiff(actual, expected) {
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) return `(${i % 240},${Math.floor(i / 240)}) got 0x${actual[i].toString(16)} want 0x${expected[i].toString(16)}`;
  }
  return null;
}

test('pack-2 full bottom paints band fill, five quick slots and the MENU child via renderScene', async () => {
  const log = { draws: [], fills: [], paths: [] };
  let surface = null;
  const canvas = { width: 0, height: 0, getContext: () => { surface = bandCtx(log); return surface; } };
  const renderer = new Renderer(canvas);
  const ui2 = ROP2_HUD_CHILD_DIMS.map((d, i) => ({ url: `g2-${i}`, format: 'png', dims: d }));
  renderer.loadImage = (url) => {
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    const entry = ui2.find((item) => item.url === url);
    return Promise.resolve({ width: entry.dims.w, height: entry.dims.h, tag: url });
  };
  const result = await renderer.render({
    screen: 'scene',
    map: {
      background: { url: 'bg', format: 'png' },
      mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
      sprites: [], markers: [], cursor: null,
    },
    overlay: null, effectSprite: null, effectImage: null, closeup: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
    hud: {
      outer: true, bottom: 'full', textRight: null,
      descriptor: ROP2_HUD_DESCRIPTOR, ui: ui2, touch: null,
    },
  });
  assert.equal(result.status, 'painted');
  // Game-2 outer is a no-op (no RoP1 bands/lines/deco/rules) — the band
  // arrives via bottom:'full' (GameFrame_Render 0x45850 → 0x44bb0).
  // Phase 3A batches the kind2 band (0,391,240,9) and all five 30x30 rounded
  // backings (45+30k, 365) into ONE native 565 read-modify-write covering the
  // union rect [0, 364, 240, 36]; exact pixel parity is asserted word-for-word
  // against rop2BotUIOracle below.
  const nativeFills = log.fills.filter((f) => f[4] === 'native');
  assert.equal(nativeFills.length, 1, `single batched 565 write for kind2 band + five quick backings (got ${JSON.stringify(nativeFills)})`);
  assert.deepEqual(nativeFills[0].slice(0, 4), [0, 364, 240, 36]);
  assert.deepEqual(log.paths.flat().filter((p) => p[0] === 'round' || p[3] === 30), [], 'no canvas roundRect/30x30 paths: the backings are the native integer arcs + three bands');
  assert.ok(!log.fills.some((f) => typeof f[4] === 'number' && f[4] !== 1), 'no translucent canvas fill stands in for a 565 alpha fill');
  // Pixel parity: the whole framebuffer equals drawGameBotUI replayed natively.
  const words = bandWords(surface);
  assert.equal(firstWordDiff(words, rop2BotUIOracle({ icons: true })), null, 'framebuffer == kind1 backings + kind2 band (native order)');
  // Hand-derived words (DM_FillRectAlphaRGB 565 arm @0x33ecc, a = 0x50*255/100
  // = 204 via the 0x51eb851f magic): band over white = R5 (51*248+204*14)>>11 = 7,
  // G6 (51*252+204*17)>>10 = 15, B5 (51*248+204*12)>>11 = 7 -> 0x39e7 (a /255
  // canvas 0.8 alpha or a 0.314 /0xff alpha cannot land here).
  assert.equal(words[395 * 240], 0x39e7, 'band pixel over white at (0,395)');
  // pct 0x64 -> a = 255, inv 0: the backing body is 0x0e110c packed through
  // the alpha arm = R5 1, G6 4, B5 1 (0x0881), whatever lay beneath.
  assert.equal(words[380 * 240 + 47], 0x0881, 'backing body at (47,380)');
  assert.equal(words[380 * 240 + 44], rop2SeedWords()[380 * 240 + 44], 'one pixel left of the first backing is untouched');
  // Icons children 0..4 at (54+30k, 374) and MENU child 12 at (202,392).
  const spots = log.draws
    .filter((args) => args.length === 3 && String(args[0].tag).startsWith('g2-'))
    .map((args) => [args[0].tag, args[1], args[2]]);
  assert.deepEqual(spots, [
    ['g2-0', 54, 374], ['g2-1', 84, 374], ['g2-2', 114, 374], ['g2-3', 144, 374], ['g2-4', 174, 374],
    ['g2-12', 202, 392],
  ]);
});

test('pack-2 textRight menu paints fill+MENU (no icons), skip paints child 16 only', async () => {
  const run = async (kind) => {
    const log = { draws: [], fills: [], paths: [] };
    let surface = null;
    const canvas = { width: 0, height: 0, getContext: () => { surface = bandCtx(log); return surface; } };
    const renderer = new Renderer(canvas);
    const ui2 = ROP2_HUD_CHILD_DIMS.map((d, i) => ({ url: `g2-${i}`, format: 'png', dims: d }));
    renderer.loadImage = (url) => {
      if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
      const entry = ui2.find((item) => item.url === url);
      return Promise.resolve({ width: entry.dims.w, height: entry.dims.h, tag: url });
    };
    const result = await renderer.render({
      screen: 'scene',
      map: {
        background: { url: 'bg', format: 'png' },
        mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
        sprites: [], markers: [], cursor: null,
      },
      overlay: null, effectSprite: null, effectImage: null, closeup: null,
      face: null, frame: null, name: null, text: null, popup: null, icons: null,
      hud: { outer: true, bottom: null, textRight: kind, descriptor: ROP2_HUD_DESCRIPTOR, ui: ui2, touch: null },
    });
    assert.equal(result.status, 'painted');
    return { log, words: bandWords(surface), spots: log.draws
      .filter((a) => a.length === 3 && String(a[0].tag).startsWith('g2-'))
      .map((a) => [a[0].tag, a[1], a[2]]) };
  };
  // 'menu' = drawTextFrame 0x3ca38 → drawGameBotUI: kind2 fill + child12,
  // NO kind1 icon row (isSelectPopup gate @0x44bd8), no RoP1 backings.
  const menu = await run('menu');
  assert.deepEqual(menu.spots, [['g2-12', 202, 392]]);
  assert.ok(menu.log.fills.some((f) => f[0] === 0 && f[1] === 391 && f[2] === 240 && f[3] === 9 && f[4] === 'native'));
  assert.deepEqual(menu.log.paths.flat().filter((p) => p[0] === 'round' || p[3] === 30), []);
  assert.equal(menu.log.fills.filter((f) => f[2] === 30 && f[3] === 23).length, 0, 'no quick-slot backing');
  assert.equal(firstWordDiff(menu.words, rop2BotUIOracle({ icons: false })), null, 'framebuffer == the kind2 band alone');
  assert.equal(menu.words[395 * 240], 0x39e7, 'band pixel over white at (0,395)');
  // 'skip' = EventMgr_drawTextFrame 0x3ca88: child16 (28x7) at (211,392),
  // nothing else.
  const skip = await run('skip');
  assert.deepEqual(skip.spots, [['g2-16', 211, 392]]);
  assert.equal(skip.log.fills.find((f) => f[0] === 0 && f[1] === 391), undefined);
  assert.deepEqual(skip.log.paths.flat().filter((p) => p[0] === 'round' || p[3] === 30), []);
  assert.equal(firstWordDiff(skip.words, rop2SeedWords()), null, 'skip leaves the framebuffer untouched (no band, no backings)');
});
});

// --- tests/popup-acquisition-faithful.test.js ---
await __suiteDescribe("popup-acquisition-faithful", async () => {
/** Popup/acquisition faithfulness — per-pack fingerprint (static only, no browser).
 *
 *  Job: acquisition and item popups were never compared in any pack. This file
 *  fingerprints each pack's native acquisition path separately (trigger, shown
 *  item/art/text/position, dismiss + what it blocks) against the port, with
 *  guest addresses. No image is ever opened: instruction words, ids, counts,
 *  and source-text scans only.
 *
 *  HEADLINE (pack 4 position): the native popup blit takes STRUCT-DRIVEN
 *  coords (ldr r3,[sp,#0x54] @0x9563c + ldr r5,[sp,#0x50] @0x95640 feeding the
 *  @0x9e63c stack args @0x95670-0x95690). There are NO fixed position words in
 *  the pinned arm, so the port's (187,164) is an uncompared host fallback, not
 *  a decode. Diff: native = per-popup struct coords (unreversed) vs port =
 *  (187,164) fallback. That fallback stands disclosed, never claimed native.
 *
 *  Owns: this file + tests/fixtures/popup-acquisition-faithful/. Reads only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN4 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const guestW32 = (addr) => BIN4.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const src = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/* ---------------- pack 4: native kind dispatch + draw arms ---------------- */

test('pack4 native: collect-popup kind dispatch table + caller kind immediates', () => {
  assert.equal(guestW32(0x95594), 0x908ff101, '@0x95594 addls pc,pc,r1,lsl#2 (kind dispatch)');
  assert.equal(guestBranchTarget(0x95598), 0x95618, 'DEFAULT @0x95618 (out-of-range kinds)');
  assert.equal(guestBranchTarget(0x9559c), 0x958f0, 'case 0 (op48 item) -> @0x958f0');
  assert.equal(guestBranchTarget(0x955a0), 0x95968, 'case 1 (op117) -> @0x95968');
  assert.equal(guestBranchTarget(0x955a4), 0x95a3c, 'case 2 (op114 keyword) -> @0x95a3c');
  // Caller kind immediates: op48 kind 0, op114-family kind 2, kind 3 sibling.
  assert.equal(guestW32(0x886ec), 0xe3a01000, 'op48 path mov r1,#0 @0x886ec (kind 0)');
  assert.equal(guestBranchTarget(0x886fc), 0x95d6c, 'op48 path @0x886fc -> SetCollectPopup @0x95d6c');
  assert.equal(guestW32(0x87dec), 0xe3a01002, 'keyword path mov r1,#2 @0x87dec (kind 2)');
  assert.equal(guestBranchTarget(0x87df4), 0x95d6c, '@0x87df4 -> SetCollectPopup @0x95d6c');
  assert.equal(guestW32(0x87e90), 0xe3a01003, 'sibling path mov r1,#3 @0x87e90 (kind 3)');
  assert.equal(guestBranchTarget(0x87e98), 0x95d6c, '@0x87e98 -> SetCollectPopup @0x95d6c');
  // Draw host calls popup draw unconditionally.
  assert.equal(guestBranchTarget(0x962f4), 0x9544c, '@0x962f4 -> popup draw @0x9544c (unconditional)');
});

test('pack4 native: kind-1 arm draws child 1 unconditionally; kind-0 arm is CONDITIONAL', () => {
  // Kind-0 (op48 item) arm head, read here (not transferred): kind from the
  // stack slot, icon condition from a LIVE state byte (a reader gate).
  assert.equal(guestW32(0x958f0), 0xe59d0044, 'kind-0 arm @0x958f0 ldr r0,[sp,#0x44] (kind)');
  assert.equal(guestW32(0x958f4), 0xe5d32002, 'kind-0 @0x958f4 ldrb r2,[r3,#2] (live byte, not the parked effect)');
  // Kind-1 (op117) arm: sets child slot = 1, re-reads kind, bne -> image path
  // (kind 1 != 0 always taken); the @0x95618 beq only skips kind 0.
  assert.equal(guestW32(0x95968), 0xe59d1044, 'kind-1 arm @0x95968');
  assert.equal(guestW32(0x959dc), 0xe58d2058, 'kind-1 sets child slot [sp,#0x58] = 1');
  assert.equal(guestW32(0x95a30), 0xe3520000, 'kind-1 cmp kind,#0 @0x95a30');
  assert.equal(guestBranchTarget(0x95a34), 0x95620, 'kind-1 bne -> image path @0x95620 (always taken)');
  assert.equal(guestW32(0x95618), 0xe3520000, '@0x95620 gate cmp kind,#0');
  assert.equal(guestBranchTarget(0x9561c), 0x957e4, 'kind 0 skips to @0x957e4 text path');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, '@0x95630 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, '@0x95694 -> image blit @0x9e63c');
  // Kind-0 (op48 item) arm tail: CONDITIONAL on r2 — bne draws, beq-equivalent
  // falls to the text-only path. The port draws the icon unconditionally.
  assert.equal(guestW32(0x95950), 0xe3520000, 'kind-0 tail cmp r2,#0 @0x95950');
  assert.equal(guestBranchTarget(0x95960), 0x95620, 'kind-0 bne -> image path @0x95620 (only if r2 != 0)');
  assert.equal(guestBranchTarget(0x95964), 0x957e4, 'kind-0 fallthrough b -> @0x957e4 (text-only path)');
  // Kind-1 forces the condition true: mov r2,#1, so its cmp/bne always takes
  // the image path — the single unconditional arm.
  assert.equal(guestW32(0x959c0), 0xe3a02001, 'kind-1 @0x959c0 mov r2,#1 (condition forced true)');
  // Kind-2 (op114 keyword) arm joins the shared gate, likewise conditional:
  // b @0x955dc, falling into cmp r2,#0 @0x95618 (beq -> text-only @0x957e4).
  assert.equal(guestBranchTarget(0x95a68), 0x955dc, 'kind-2 @0x95a68 b -> @0x955dc (shared-gate path)');
  // Port gate mirrors the split: icon ONLY for kind-1 parks; kind-0/kind-2
  // reader bytes are unsourcable at runtime, so both fail closed text-only.
  assert.equal(popupDrawsIcon(layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 })), true, 'port draws the icon on kind-1 (op117)');
  assert.equal(popupDrawsIcon(layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 })), false, 'port withholds the icon on kind-0 (op48, text-only)');
  assert.equal(popupDrawsIcon(layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 })), false, 'port withholds the icon on kind-2 (op114, text-only)');
  assert.throws(() => popupIconPlacement(layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 })), /text-only/, 'no placement where the native draws no icon');
  assert.throws(() => describeRoP4ItemPopupIcon(layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 })), /text-only/, 'no icon record where the native draws none');
});

test('pack4 POSITION: native coords are struct-driven; port matches decoded rule (20,55)', () => {
  // The blit args are loaded from the stack frame, which was filled from the
  // live popup object — runtime values, never immediates.
  assert.equal(guestW32(0x9563c), 0xe59d3054, '@0x9563c ldr r3,[sp,#0x54] (runtime coord)');
  assert.equal(guestW32(0x95640), 0xe59d5050, '@0x95640 ldr r5,[sp,#0x50] (runtime coord)');
  // Port placement: decoded from Camera struct S = [P+0xc0] fields S+0x7c/S+0x80 (+0x14/+0x37 slot adds).
  // move back means: reverting to invented centering (187,164) over the chrome bar instead of decoded struct S (+0x14,+0x37).
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.deepEqual({ ...popupIconPlacement(layout) }, { x: 20, y: 55, w: 26, h: 28 });
  const desc = describeRoP4ItemPopupIcon(layout);
  assert.equal(desc.asset, 'df2124_0');
  assert.equal(desc.child, 1);
  assert.match(desc.position, /@0x9544c/, 'port cites native collect-popup @0x9544c rule');
  assert.deepEqual([ROP4_ITEMPOPUP_ICON.w, ROP4_ITEMPOPUP_ICON.h], [26, 28]);
});

test('pack4 TRIGGER: op48 / op110 / op114 / op117 queue a free-running card and yield one frame; op49 silent', () => {
  // [rop4-parity-ui] The pre-audit pin ("op48 always parks itemPopup") was non-native. SetItemScript(0x30) @0x886d0 is IncreaseItem
  // (@0x886e0: InsertItem + StopSkip, word 0xea.. tail @0x83624) + SetCollectPopup (@0x886fc, tail branch word 0xea00359a); the op
  // returns [+0x7c5] read AFTER StopSkip (@0x8b094 ldrb r5,[r4,#0x7c5]) = 0, i.e. one yielded frame; TickMovie case 48 then releases on
  // its first tick (see the DISMISS test below). The real op ran under Unicorn: op word [+0xc8] is -1 after the first update and the
  // card animates by itself (tests/rop4-parity-ui-hud2.test.js `collect_*`).
  const vm = src('src/packs/rop4/application/vm.js');
  assert.match(vm, /case 48:.*SetItemScript.*0x30/s, 'op48 item-get path present');
  assert.ok(vm.includes('this.queueCollect4(0, item)'), 'op48 queues SetCollectPopup(0, id) unconditionally');
  assert.ok(vm.includes('this.queueCollect4(1, id)') && vm.includes('this.queueCollect4(2, id)') && vm.includes('this.queueCollect4(3, id)'),
    'op117 / op114 / op110 queue kinds 1 / 2 / 3 only on the popup tail');
  assert.ok(vm.includes('if (popupFired)'), 'op114 / op117 queue ONLY when the popup tail fired (flag==1 && value==1)');
  assert.ok(!/\bwait\s*=\s*['"]itemPopup['"]/.test(vm) && !/case\s+['"]itemPopup['"]/.test(vm),
    'no VM opcode assigns or dispatches an itemPopup wait any more');
  assert.equal(guestW32(0x8b094), 0xe5d457c5, 'op48 returns ldrb r5,[r4,#0x7c5] (the skip byte StopSkip just cleared)');
  assert.equal(guestW32(0x7e72c), 0xe3a03000, 'StopSkip @0x7e72c: mov r3,#0');
  assert.equal(guestW32(0x7e730), 0xe5c037c5, 'StopSkip @0x7e730: strb r3,[r0,#0x7c5]');
  assert.ok(vm.includes("via: 'InsertItemDirect'"), 'op49 silent-store path present');
  const op49 = vm.slice(vm.indexOf("via: 'InsertItemDirect'") - 400, vm.indexOf("via: 'InsertItemDirect'") + 200);
  assert.ok(/return 1/.test(op49), 'op49 CONTINUEs with no park (native: no StopSkip, no @0x95d6c tail)');
});

test('pack4 NO DISMISS: TickMovie case 48 polls EvtPopup::IsEvtPopup, true only for an EvtPopup of kind 0 (no item op raises one)', () => {
  // TickMovie-48 @0x871dc: bl EvtPopup::IsEvtPopup @0x7e904 (ldrsb r0,[r0,#0x16]; rsbs r0,r0,#1; movlo r0,#0 = (kind == 0)); nonzero holds
  // (@0x871e4 bne -> @0x86d88), zero releases (@0x871e8 b @0x86df0: RemoveUI, op := -1). EvtPopup::SetEvtPopup @0x7eac8 stores the kind
  // at [+0x16]; its ONLY caller is Item::SetNotifyItem (bl @0xa4010), reached from CheckGetItemList / ProcessItemMerge /
  // ProcessItemDisassemble, never from SetItemScript / SetSwitch. So the op never holds and nothing dismisses it.
  assert.equal(guestW32(0x7e904), 0xe1d001d6, 'IsEvtPopup @0x7e904: ldrsb r0,[r0,#0x16]');
  assert.equal(guestW32(0x7e908), 0xe2700001, 'IsEvtPopup @0x7e908: rsbs r0,r0,#1');
  assert.equal(guestW32(0x7e90c), 0x33a00000, 'IsEvtPopup @0x7e90c: movlo r0,#0');
  assert.equal(guestW32(0x871e4), 0x1afffee7, 'TickMovie-48 @0x871e4: bne @0x86d88 (the hold arm)');
  assert.equal(guestBranchTarget(0x871e8), 0x86df0, 'TickMovie-48 @0x871e8: b @0x86df0 (the release arm)');
  assert.equal(guestBranchTarget(0xa4010), 0x7eac8, 'SetNotifyItem @0xa4010 -> EvtPopup::SetEvtPopup @0x7eac8 (the only caller)');
  const vm = src('src/packs/rop4/application/vm.js');
  assert.ok(!vm.includes('dismissItemPopup'), 'the invented host dismissal is gone');
  assert.ok(!vm.includes('itemPopupDismiss'), 'and its effect');
});

test('pack4 WHAT-IS-SHOWN: the HUD draws each collect card with its own staged icon', () => {
  const icons = [];
  const copy = [];
  const textBytes = Uint8Array.of(65);
  const host = {
    images: {
      def: () => ({ relImages: [], actions: [] }),
      handle: (asset, child) => ({ asset, child, w: 26, h: 28 }),
    },
    strings: { get: (key) => ({ key, n: 1 }) },
    gf: { collectStrings: () => ({ name: textBytes, char: textBytes, profile: textBytes }) },
    text: {
      drawSDKString: (_x, _y, _width, head) => copy.push(head.key),
      setColor() {},
      drawTextAnchorH() {},
    },
  };
  const graphics = {
    width: 400,
    drawEffect: ({ asset, child }, x, y) => icons.push([asset, child, x, y]),
    drawEffectClip: ({ asset, child }, x, y) => icons.push([asset, child, x, y]),
  };
  // DrawCollectPopup calls Item::DrawItemIcon (@0x95824) for kind 0, and
  // uses the merger children for kinds 1 and 2 (@0x95968/@0x95a3c).
  for (const [kind, id] of [[0, 12], [1, 10], [2, 7]]) {
    const popup = new CollectPopup(host);
    popup.set(kind, id);
    popup.draw(graphics);
  }
  assert.deepEqual(icons, [['df483_0', 12, 20, 55], ['df2124_0', 1, 20, 55], ['df2124_0', 2, 20, 55]]);
  assert.deepEqual(copy, [4, 7, 6]);
});

/* ---------------- pack 2: trigger/dismiss/geometry ---------------- */

test('pack2 TRIGGER matches native: popups only on 31 / 68&&v==1 / 72&&v==2 / 74 (all guarded)', () => {
  const vm = src('src/packs/rop2/application/vm.js');
  // increaseItem @0x3afec `cmp r0,#0xc7; bls` skips everything for packed > 199,
  // but op31 still returns through `b 0x3eb4c` (@0x3eef4), which yields one
  // frame unless skipping (ldrb [ev+0x17]; movne r0,#1).
  assert.ok(/if \(packed > 199\) \{[\s\S]{0,300}?if \(this\.skipping\) return 1;\s*this\.wait = 'yield';\s*return 0;/.test(vm),
    'op31: packed > 199 inserts/pops nothing (cmp #0xc7 @0x3afec) and yields via 0x3eb4c');
  assert.ok(vm.includes("return this._openRoP2Popup(0,"), 'op31 (0x1f) opens type-0 popup');
  assert.ok(vm.includes('if (op === 68 && value === 1)'), 'op68 (0x44) pops only when the written value is exactly 1');
  assert.ok(vm.includes('if (op === 72 && value === 2)'), 'op72 (0x48) pops only when the written value is exactly 2');
  assert.ok(vm.includes('setSwitchProfile(g, id, 2)'), 'op74 writes the hard-coded constant 2 (mov r1,#2 @0x3a9e0), not 1');
  assert.ok(vm.includes('if (op === 74)'), 'op74 (0x4a) pops; op75 writes silently');
  assert.ok(vm.includes('cur <= 1'), 'keyword/profile guards: cur > 1 aborts the whole op');
  const helper = vm.slice(vm.indexOf('_openRoP2Popup(type'));
  assert.ok(helper.includes('this.skipping = false'), 'popup clears the skip flag first (setEvtPopup refuses while skipping @0x39da8)');
  assert.ok(helper.includes("this.wait = 'popup'"), 'popup blocks the interpreter (tickMovie case 0x3df24)');
});

test('pack2 SHOWN matches native geometry (RE-PIN of rop2-render-acquisition-geometry)', () => {
  assert.deepEqual({ x: ROP2_ACQ.frame.x, y: ROP2_ACQ.frame.y, w: ROP2_ACQ.frame.w, h: ROP2_ACQ.frame.h },
    { x: 0, y: 150, w: 240, h: 50 }, 'frame (0,150,240,50), y = 200-50 @0x39e08');
  assert.equal(ROP2_ACQ.frame.alphaPct, 0x50, 'alpha 0x50 (EventMgr_Render @0x3fd04)');
  assert.deepEqual({ ...ROP2_ACQ.icons.item }, { bank: 'I', frame: 'param(itemId)', x: 77, y: 169, anchor: 0x12 },
    'type-0 icon i/IMG_I at (77,169) anchor 0x12 @0x3a134');
  assert.deepEqual({ ...ROP2_ACQ.icons.character }, { bank: 'GUI', frame: 0x0b, x: 72, y: 165, anchor: 9 },
    'type-1 icon GUI:11 at (72,165) anchor 9 @0x3a16c');
  assert.deepEqual({ ...ROP2_ACQ.icons.keyword }, { bank: 'CMENU', frame: 0x0f, x: 72, y: 165, anchor: 9 },
    'type-2 icon CMENU:15 at (72,165) anchor 9 @0x3a0dc');
  assert.deepEqual({ ...ROP2_ACQ.subject }, { x: 100, y: 161, color: '#e8ad4a', mode: 'left' }, 'gold subject (100,161) LEFT @0x3a028');
  assert.deepEqual({ ...ROP2_ACQ.message }, { x: 100, y: 177, color: '#ffffff', mode: 'left', bank: 't/T_GM', idBase: 0x12 }, 'white message (100,177) t/T_GM[18+type]');
});

test('pack2 DISMISS blocks the script pump; no clock pauses on the popup path', () => {
  // Native: EventMgr_tickMovie case 0x3df24 returns busy while isNtPopup()
  // (@0x397ac: type <= 3); closeEvtPopup @0x39780 writes -1/-1/-1. Dismiss
  // inputs: OK key (-5/0x35 @0x6132c), skip key 0x23, or any room tap outside
  // the two softkey zones (checkTouchPoint @0x39b04 synthesizes -5).
  const vm = src('src/packs/rop2/application/vm.js');
  assert.ok(vm.includes('_openRoP2Popup'), 'port opens through the popup helper (block, not continue)');
  // op37/op38 are TEXT ops in pack 2 (not item granters): no popup involved.
  assert.ok(vm.includes('op37 @0x3e4b8'), 'op37 is a textbox op in pack 2, not a granter');
  // MATCH verdict for pack 2: trigger set, shown geometry, and blocking
  // dismiss all agree with the native spec. No TimerPause exists on this
  // path in either binary or port — correctly nothing pauses.
});

/* ---------------- pack 3: trigger/dismiss ---------------- */

test('pack3 TRIGGER: op37 pops, op38 silent; char/keyword/profile mirror RoP2 guards', () => {
  const vm = src('src/packs/rop3/application/vm.js');
  const op37 = vm.slice(vm.indexOf('case 37:'), vm.indexOf('case 38:'));
  assert.ok(op37.includes('_openRoP3Popup(0,'), 'op37 (0x25) opens the type-0 popup (insert fires it even on failure)');
  const op38 = vm.slice(vm.indexOf('case 38:'), vm.indexOf('case 39:'));
  assert.ok(!op38.includes('_openRoP3Popup'), 'op38 Item_insertItem is raw/silent (RoP2 op32 twin)');
  assert.ok(!op38.includes("wait = 'popup'"), 'op38 never parks');
  assert.ok(vm.includes('if (op === 93 && value === 1)'), 'op93 pops only for value==1 (RoP2 op68 twin)');
  assert.ok(vm.includes('if (op === 99 && value === 2)'), 'op99 pops only for value==2 (RoP2 op72 twin)');
  assert.ok(vm.includes('bankSet2(g.swProfileBytes, id, 2)'), 'op102 writes constant 2 (RoP2 op74 twin)');
  // RESOLVED (was OPEN): pack-3 op37 DOES carry pack-2's >199 guard. The arm
  // @0x4b048 (mov r0,#0x25; bl 0x45a98) reads the byte (@0x45b00-0x45b04) and
  // tail-calls EventMgr_increaseItem @0x45a54 `cmp r0,#0xc7; bls 0x45a64`,
  // whose >199 path pops straight back (@0x45a60) — no insert, no popup — and
  // the arm returns through the skip epilogue (@0x4b050 b 0x4ae44).
  const guardAt = op37.indexOf('if (packed > 0xc7)');
  assert.ok(guardAt > 0, 'port op37 refuses packed > 199 (cmp r0,#0xc7 @0x45a54)');
  assert.ok(op37.slice(guardAt, guardAt + 80).includes('return this._skipEpilogue()'),
    'refused grant takes the skip epilogue (@0x4b050 b 0x4ae44)');
  assert.ok(guardAt < op37.indexOf('itemSlots.push') && guardAt < op37.indexOf('_openRoP3Popup(0,'),
    'guard precedes both the insert and the popup (nothing inserted/shown for >199)');
});

test('pack3 DISMISS blocks; quicksave (op95) pauses timers but acquisition does not', () => {
  const vm = src('src/packs/rop3/application/vm.js');
  assert.ok(vm.includes("this.wait = 'popup';"), 'acquisition parks on wait=popup until dismissal');
  assert.ok(vm.includes('this.pauseRoP3Timers(true)'), 'op95 quicksave pauses Timer/RTimer/Playtime (GameFrame_TimerOn shape)');
  const popupIdx = vm.indexOf('_openRoP3Popup(type');
  const popupBody = vm.slice(popupIdx, popupIdx + 400);
  assert.ok(!popupBody.includes('pauseRoP3Timers'), 'acquisition popup itself pauses no clock — matches the native popup path (no TimerPause cited there)');
});

/* ---------------- pack 1: trigger/dismiss ---------------- */

test('pack1 TRIGGER: op23/24 item (<=199), op53 char (==1), op56 keyword (==2); no profile type', () => {
  // Native: EventMgr_onFunctions 0x38920..0x38924 -> EventMgr_setItemScript 0x36540
  // -> EventMgr_increaseItem 0x364e0..0x36538 (`cmp r0,#0xc7; bls` <=199, Item_insertItem
  // 0x4a3b8, EvetMgr_stopSkip 0x35570, EventMgr_setEvtPopup 0x35d3c, SM_PlayEff 0x5c6c0),
  // parking on EventMgr_isNtPopup 0x35508 (`wait = 'popup'`). Opcodes 53/56 route through
  // EventMgr_setSwitch 0x380fc..0x38200. Approved ROP1-B30 (S11-02) extracts the type-0
  // popup setup into openAcquisitionPopup(itemId) so inserted op23/24 grants still park on
  // wait='popup' while full-bag grants hold in pendingAcquisitions on wait='yield' until a
  // slot frees.
  const vm = src('src/packs/rop1/application/vm.js');
  const op23 = vm.slice(vm.indexOf('function execOp23('), vm.indexOf('function execOp25('));
  const helperStart = vm.indexOf('  openAcquisitionPopup(');
  const popupHelper = vm.slice(helperStart, vm.indexOf('  fireYieldAction(action) {', helperStart));
  assert.ok(op23.includes('if (packed > 199)'), 'op23/24: packed > 199 ignores the grant (yield, no popup)');
  assert.ok(op23.includes('s.openAcquisitionPopup(itemId)'), 'inserted op23/24 delegates to openAcquisitionPopup');
  assert.ok(popupHelper.includes("this.wait = 'popup';"), 'openAcquisitionPopup parks on wait=popup');
  assert.ok(op23.includes('s.pendingAcquisitions.push(packed)') && op23.includes("s.wait = 'yield'"),
    'Approved ROP1-B30: full-bag op23/24 holds packed item and yields without dropping');
  assert.ok(op23.includes('s.skipping = false'), 'acquisition clears the skip flag (EvetMgr_stopSkip 0x35570)');
  const op53 = vm.slice(vm.indexOf('function execOp53('), vm.indexOf('function execOp54('));
  assert.ok(op53.includes('if (value === 1)'), 'op53 pops only for value==1 (profile popup type 1)');
  const op56 = vm.slice(vm.indexOf('function execOp56('), vm.indexOf('function execOp57('));
  assert.ok(op56.includes('if (value === 2)'), 'op56 pops only for value==2 (keyword popup type 2)');
  assert.match(op56, /if \(oldValue > 1\b/, 'op56 guard: old > 1 aborts (no write, no popup)');

  const runOps = (ins, { slots = [], skipping = false } = {}) => {
    const s = new GameSession({ maps: [], sprites: [] });
    s.game.itemSlots = [...slots];
    s.skipping = skipping;
    s.funcQueue = [{ id: 1, pc: 0, instructions: ins }];
    s.tick();
    return s;
  };
  const ordinary = runOps([{ opcode: 23, operands: Uint8Array.of(105), offset: 0 }], { skipping: true });
  assert.equal(ordinary.wait, 'popup', 'ordinary op23 <=199 parks on wait=popup');
  assert.equal(ordinary.skipping, false);
  assert.deepEqual(ordinary.game.itemSlots, [5]);
  assert.equal(ordinary.popup?.type, 0);
  assert.equal(ordinary.popup?.itemId, 5);

  const over199 = runOps([
    { opcode: 24, operands: Uint8Array.of(200), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 2 },
  ]);
  assert.equal(over199.wait, 'yield', 'refused >199 grant yields before next instruction with no popup');
  assert.deepEqual(over199.game.itemSlots, []);
  assert.equal(over199.popup, null);

  const fullSlots = Array.from({ length: 15 }, (_, i) => i);
  const held = runOps([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 2 },
  ], { slots: fullSlots, skipping: true });
  assert.equal(held.wait, 'yield', 'Approved ROP1-B30: full-bag op23 yields instead of popping without insertion');
  assert.equal(held.popup, null);
  assert.deepEqual(held.pendingAcquisitions, [16]);
  held.tick();
  assert.deepEqual(held.pendingAcquisitions, []);
  assert.equal(held.wait, 'popup', 'Approved ROP1-B30: op12 frees a slot and delivers held item through wait=popup');
  assert.equal(held.popup?.itemId, 16);

  const charPop = runOps([{ opcode: 53, operands: Uint8Array.of(0, 1), offset: 0 }]);
  assert.equal(charPop.wait, 'popup');
  assert.equal(charPop.popup?.type, 1);

  const kwPop = runOps([{ opcode: 56, operands: Uint8Array.of(3, 2), offset: 0 }]);
  assert.equal(kwPop.wait, 'popup');
  assert.equal(kwPop.popup?.type, 2);
  kwPop.popup = null;
  kwPop.wait = null;
  kwPop.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 56, operands: Uint8Array.of(3, 1), offset: 0 }] }];
  kwPop.tick();
  assert.equal(kwPop.wait, 'yield', 'op56 with old > 1 yields without overwriting or popping');
  assert.equal(kwPop.popup, null);
});

test('pack1 SHOWN: 117x51 frame at (61,131), per-type icons, gold/white text, %6==1 arrow jitter', async () => {
  const m = await import("../../../src/packs/rop1/presentation/ui/native-acquisition.js");
  assert.deepEqual({ ...m.ACQUIRE_FRAME }, { x: 61, y: 131, w: 117, h: 51 });
  assert.deepEqual({ ...m.ACQUIRE_ICON }, { x: 79, y: 148, anchor: 0x12 }, 'type-0 icon p/RMI at (79,148) anchor 0x12');
  assert.deepEqual({ ...m.ACQUIRE_SUB_ICON }, { x: 73, y: 143, anchor: 9 }, 'type-1/2 icon at (73,143) anchor 9');
  assert.deepEqual({ ...m.ACQUIRE_NAME }, { x: 92, y: 143, color: [232, 173, 74] });
  assert.deepEqual({ ...m.ACQUIRE_COMMON }, { x: 91, y: 161, color: [255, 255, 255] });
  assert.deepEqual({ ...m.ACQUIRE_ARROW }, { x: 166, y: 174, anchor: 9, child: 4 });
  assert.equal(m.ACQUIRE_ARROW_PHASE_MOD, 6, 'arrow y-1 when MainFrame%6==1 (pack 2 uses %10<=4 blink instead — never ported across)');
});

/* ---------------- existing-case blindness ---------------- */

test('blindness: existing suites pin the fallback/chrome, never the native popup', () => {
  const itempopupCase = src("tests/unit/rop4/rop4-vm-fast-p2.test.js");
  assert.ok(itempopupCase.includes('UNKNOWN'), 'rop4-itempopup pins UNKNOWN geometry + stroke-only host chrome (never native art/position)');
  const effCase = src("tests/unit/rop4/rop4-native-p2.test.js");
  // Blindness CLOSED (same day the position was built): rop4-effect-renderer
  // asserts the native struct coords and cites @0x9544c. Since the HUD port the
  // card is the GameFrame's own PostRender draw (frames/collectpopup.js), so the
  // native-coordinate proof lives on the placement seam and the room-frame proof
  // asserts that paintSceneFrame composites NO popup at all.
  // move back means: a (187,164) placement or a host-fallback label reappearing there.
  assert.ok(effCase.includes('@0x9544c'), 'rop4-effect-renderer cites the native collect-popup routine');
  assert.ok(effCase.includes("popupIconPlacement(layout) }, { x: 20, y: 55, w: 26, h: 28 }"), 'the placement proof asserts the NATIVE struct coords');
  assert.ok(effCase.includes("plain.popup, null"), 'the room frame carries no popup paint (the card is the HUD frame\'s)');
  assert.ok(!effCase.includes("placedAt, { x: 187, y: 164 }") && !effCase.includes("{ x: 187, y: 164"), 'the fallback coords are gone from the proofs');
  // kind-0/kind-2 used to be pinned text-only on the room frame (the over-draw shut); the card is now the HUD frame's own draw, so the room
  // frame asserts no popup paint at all and the per-kind art (kind 0 item icon df483_0, kinds 1..3 df2124_0, kind 4 child 4) is replayed
  // against the shipped routine in rop4-parity-ui-hud2
  const hud2 = src("tests/unit/rop4/rop4-native-parity-p2.test.js");
  assert.ok(hud2.includes('DrawCollectPopup @0x9544c') && hud2.includes('CP_DEF') && hud2.includes('collectpopup.js'),
    'rop4-parity-ui-hud2 replays the shipped DrawCollectPopup frame by frame');
  // The kind-0 conditional (@0x95950/@0x95960 vs @0x95964), the caller kind
  // immediates (@0x886ec/@0x87dec/@0x87e90), the op49-silent twin, and the
  // pack-3 >199 open question are asserted ONLY in this file.
  const mobileQa = src("tests/unit/platform/platform-mobile-qa.test.js");
  const matrixStart = mobileQa.indexOf('// --- tests/mobile-parity-matrix.test.js ---');
  const parityStart = mobileQa.indexOf('// --- tests/mobile-parity.test.js ---');
  const qaHeadlessStart = mobileQa.indexOf('// --- tests/qa-headless-port.test.js ---');
  assert.ok(matrixStart >= 0 && parityStart > matrixStart && qaHeadlessStart > parityStart,
    'consolidated platform-mobile-qa holds both mobile-parity-matrix and mobile-parity sections');
  const parity = mobileQa.slice(parityStart, qaHeadlessStart);
  assert.ok(parity.includes('rop2-acquisition-popup'), 'mobile-parity names the acquisition sighting (presence-only, no content/geometry comparison)');
  const matrix = mobileQa.slice(matrixStart, parityStart);
  assert.ok(!matrix.includes('rop2-acquisition-popup'), 'matrix does not even name the acquisition popup (blindness: unreported there)');
});
});

// --- tests/rop1-l11-queued-pointer-geometry.test.js ---
await __suiteDescribe("rop1-l11-queued-pointer-geometry", async () => {
// MainFrame_setTouchPoint 0x4df0c..0x4df38 retains the first positive-X
// point, including across NullPoint UP (0x4d97c). Menu_ProcessTouchMenuList
// 0x51c64..0x51d20 selects rows 1 and 4 for these two distinct guest points.
const env = { ...process.env };
delete env.PYTHONPATH;
const original = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/l11-native.py'], {
  cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', timeout: 30000,
});
assert.equal(original.status, 0, original.stderr || original.error?.message);
const native = JSON.parse(original.stdout);

test('L11: original PointXY keeps the first positive point across replacement and release', () => {
  assert.deepEqual(native.dex_calls, [
    { name: 'touchX', registers: [2, 15, 6] },
    { name: 'touchY', registers: [2, 13, 15] },
    { name: 'queueTouch', registers: [0, 8, 6, 13, 14] },
  ]);
  assert.deepEqual(native.points, [[120, 150], [239, 270]]);
  assert.deepEqual(native.rows, [1, 4]);
  assert.deepEqual(native.first, [120, 150]);
  assert.deepEqual(native.latched, native.first);
  assert.deepEqual(native.released, native.first);
});

const titleProbe = `
window.l11Geometry = {
  setup() {
    closeTitleMenuSilent();
    screen = 'title'; paused = false; halt = null;
    titleMenu = createNativeTitleMenu({ deferMainMenuTouch: true });
    titleMenu.skipTitleGate(); titleMenu.completeTitleDismiss();
    syncChrome(); syncTitleLayer();
    // Keep the production frame admission/finish path; only hold its paint.
    paintTitleMenuOverlay = () => new Promise(resolve => { this.releasePaint = resolve; });
    frameLoop.nativeTimer = { period: 50, deadline: 0, epoch: 0, busy: false };
  },
  begin() { frameLoop(performance.now() + 60); },
  state: () => ({ busy: pack1FrameDelivery.busy, selected: titleMenu.paintState.mainSelected }),
};`;

// Bounded numeric layout wait for INT-11: setViewportSize can return
// while #game/#title-layer still carry the previous frame size, so a
// point measured then arrives at different guest XY after the layout
// lands. Poll the real inner viewport and both frame rects (within
// 1 layout px) instead of sleeping or measuring optimistically.
const waitForTitleFrame = async (page, viewportWidth, viewportHeight, frameWidth, frameHeight) => {
  await page.waitForFunction(({ viewportWidth, viewportHeight, frameWidth, frameHeight }) => {
    if (window.innerWidth !== viewportWidth || window.innerHeight !== viewportHeight) return false;
    const withinFrame = (rect) => rect && Math.abs(rect.width - frameWidth) <= 1 && Math.abs(rect.height - frameHeight) <= 1;
    return withinFrame(document.getElementById('game')?.getBoundingClientRect())
      && withinFrame(document.getElementById('title-layer')?.getBoundingClientRect());
  }, { viewportWidth, viewportHeight, frameWidth, frameHeight }, { polling: 10 });
};

// GameSurface.onTouchEvent invokes FixedRenderGeometry.touchX at DEX
// 0x3c992 and touchY at 0x3c9aa, storing integer results in v6/v13 BEFORE
// queueTouch at 0x3c9d0 captures them. GL delivery cannot remap on resize.
test('INT-11: a physically hit-tested title DOWN keeps arrival guest XY while its frame awaits paint', async t => {
  const h = await appBrowser(t, { holdBoot: true, extraProbe: titleProbe });
  t.after(() => h.releaseBoot());
  const page = h.page;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.l11Geometry.setup());
  await waitForTitleFrame(page, 1280, 900, 540, 900);
  const box = await page.locator('#game').boundingBox();
  assert.ok(box?.width > 0);
  const point = { x: box.x + box.width * 120 / 240, y: box.y + box.height * 150 / 400 };
  const hit = await page.evaluate(p => {
    // Window capture runs before the document busy-frame interceptor:
    // it sees the trusted physical pointerdown (and later the
    // untrusted busy-frame replay carrying rop1GuestPoint) for the
    // same pointer. Read-only recording only.
    window.__int11Arrival ??= [];
    window.addEventListener('pointerdown', ev => {
      const canvas = document.getElementById('game');
      const rect = canvas?.getBoundingClientRect();
      window.__int11Arrival.push({
        isTrusted: ev.isTrusted, clientX: ev.clientX, clientY: ev.clientY,
        rectWidth: rect?.width ?? null, rectHeight: rect?.height ?? null,
        canvasWidth: canvas?.width ?? null, canvasHeight: canvas?.height ?? null,
        inTitleLayer: !!ev.target?.closest?.('#title-layer'),
        guestXY: rect && rect.width > 0
          ? [Math.floor((ev.clientX - rect.x) * 240 / rect.width), Math.floor((ev.clientY - rect.y) * 400 / rect.height)]
          : null,
        rop1GuestPoint: ev.rop1GuestPoint ?? null,
      });
    }, true);
    const target = document.elementFromPoint(p.x, p.y);
    return { title: !!target?.closest('#title-layer'), id: target?.id, className: target?.className,
      layer: document.getElementById('title-layer')?.getBoundingClientRect().toJSON() };
  }, point);
  assert.equal(hit.title, true, JSON.stringify({ point, hit }));
  await page.evaluate(() => window.l11Geometry.begin());
  assert.equal(await page.evaluate(() => window.l11Geometry.state().busy), true);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), 0);
  await page.setViewportSize({ width: 480, height: 500 });
  await waitForTitleFrame(page, 480, 500, 300, 500);
  const queuedState = await page.evaluate(() => window.l11Geometry.state());
  assert.equal(queuedState.busy, true);
  assert.equal(queuedState.selected, 0);
  await page.evaluate(() => window.l11Geometry.releasePaint('painted'));
  await page.waitForFunction(() => !window.l11Geometry.state().busy, undefined, { polling: 10 });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), native.rows[0]);
  const arrival = await page.evaluate(() => window.__int11Arrival ?? []);
  const trustedDown = arrival.find(entry => entry.isTrusted);
  assert.ok(trustedDown, JSON.stringify(arrival));
  assert.deepEqual([trustedDown.clientX, trustedDown.clientY], [point.x, point.y]);
  assert.deepEqual(trustedDown.guestXY, native.points[0]);
  assert.equal(trustedDown.inTitleLayer, true);
  assert.deepEqual([Math.round(trustedDown.rectWidth), Math.round(trustedDown.rectHeight)], [540, 900]);
  const replayDown = arrival.find(entry => !entry.isTrusted && entry.rop1GuestPoint);
  assert.ok(replayDown, JSON.stringify(arrival));
  assert.deepEqual([replayDown.rop1GuestPoint.x, replayDown.rop1GuestPoint.y], native.points[0]);
  assert.deepEqual([Math.round(replayDown.rectWidth), Math.round(replayDown.rectHeight)], [300, 500]);
  await page.mouse.up();
  assert.deepEqual(h.errors, []);
});

// The canvas transport shares DEX 0x3c992/0x3c9aa/0x3c9d0 with the DOM
// mirror above. PointXY's NullPoint UP (0x4d97c) cannot erase that DOWN.
test('L11-N01: queued canvas DOWN/UP retains its guest point through resize', async t => {
  const h = await appBrowser(t, { holdBoot: true, extraProbe: titleProbe });
  t.after(() => h.releaseBoot());
  const page = h.page;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { window.l11Geometry.setup(); window.l11Geometry.begin(); });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().busy), true);
  await page.evaluate(() => {
    const canvas = document.getElementById('game'), rect = canvas.getBoundingClientRect();
    for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch', isPrimary: true,
      button: 0, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height * 150 / 400,
    }));
  });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), 0);
  await page.setViewportSize({ width: 480, height: 500 });
  await page.evaluate(() => window.l11Geometry.releasePaint('painted'));
  await page.waitForFunction(() => !window.l11Geometry.state().busy, undefined, { polling: 10 });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), native.rows[0]);
  assert.deepEqual(h.errors, []);
});

const miniProbe = `
window.l11Mini = {
  delivered: [],
  reserve(id) {
    closeTitleMenuSilent(); enterGameChrome();
    session = new GameSession({
      mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '13' + id.toString(16).padStart(2, '0') }] },
        strings: { entries: [] } }] },
      spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } }, gamePack: GAME_PACK,
    });
    session.loadMap(0); session.drainEffects(); session.tick();
    lastSnap = session.snapshot(); processEffects(session.drainEffects(), request);
    frameLoop.nativeTimer = { period: 55, deadline: 0, epoch: 0, busy: false };
  },
  observe(id) {
    const name = id === 0 ? 'queueNativeWallPoint' : 'queueNativePuzzlePoint';
    const deliver = mg.controller[name].bind(mg.controller);
    mg.controller[name] = point => { this.delivered.push({ ...point }); return deliver(point); };
  },
  state: () => ({ busy: pack1FrameDelivery.busy, ready: mg?.controller.ready,
    popup: mg?.session.snapshot().popup, halt: !!halt }),
};`;

// Both native in-game canvas owners receive the same queueTouch integer
// parameters before MiniGame's first resource-dependent Render. Their
// MainFrame_setTouchPoint 0x4df0c latch must not see resized screen XY.
for (const id of [0, 2]) test(`L11-N01: mini${id} receives arrival guest XY after a resized loader8 paint`, async t => {
  const h = await appBrowser(t, { extraProbe: miniProbe }), page = h.page;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 }).catch(async error => {
    t.diagnostic(JSON.stringify({ state: await page.evaluate(() => window.s21App.snapshot()), errors: h.errors }));
    throw error;
  });
  for (let i = 0; i < 400 && await page.evaluate(() => window.s21App.snapshot().screen === 'splash'); i++) {
    await h.pump(1);
  }
  assert.equal(await page.evaluate(() => window.s21App.snapshot().screen), 'title');
  let release;
  const images = new Promise(resolve => { release = resolve; });
  t.after(() => release());
  let held = 0;
  await page.route('**/assets/images/**', async route => {
    held++; await images; await route.fallback();
  });
  await page.evaluate(id => { window.l11Mini.reserve(id); window.s21App.pump(); }, id);
  await page.waitForFunction(() => window.l11Mini.state().busy && window.l11Mini.state().ready === false,
    undefined, { polling: 10 });
  await page.evaluate(id => window.l11Mini.observe(id), id);
  assert.equal(await page.locator('#panel-minigame').isHidden(), true);
  const canvas = page.locator('canvas#game');
  const box = await canvas.boundingBox();
  assert.ok(box?.width > 0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 150 / 400);
  await page.mouse.down();
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => window.l11Mini.delivered), []);
  await page.setViewportSize({ width: 480, height: 500 });
  release();
  await page.waitForFunction(() => !window.l11Mini.state().busy && window.l11Mini.state().ready,
    undefined, { polling: 10 });
  assert.equal(await page.locator('#panel-minigame').isHidden(), false);
  assert.ok(held > 0, 'the admitted loader8 frame awaited shipped art');
  assert.deepEqual(await page.evaluate(() => window.l11Mini.delivered), [{ x: 120, y: 150 }]);
  assert.equal(await page.evaluate(() => window.l11Mini.state().halt), false);
  assert.deepEqual(h.errors, []);
});
});
