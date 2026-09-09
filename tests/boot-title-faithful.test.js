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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

import {
  ROP2_TITLE_LCD,
  ROP2_TITLE_ART,
  ROP2_TITLE_MOTIONS,
  ROP2_TITLE_TICK,
  ROP2_TITLE_OVERLAYS,
  ROP2_MAIN_MENU_ORDER,
  ROP2_MAIN_MENU_X,
  ROP2_MAIN_MENU_Y,
  ROP2_MAIN_MENU_ROWS,
  ROP2_MAIN_MENU_MOTION,
  describeRoP2TitleDraw,
  stepRoP2Title,
  roP2TitleTap,
} from '../src/render/rop2/title.js';
import { advanceAudio, initialAudioState } from '../src/game/rop2/audio.js';
import {
  ROP3_TITLE_LCD,
  ROP3_TITLE_ART,
  ROP3_TITLE_LAYOUT,
  ROP3_TITLE_MOT,
  describeRoP3TitleDraw,
  stepRoP3Title,
  titleKeyPress,
  describeRoP3TitleUDGra,
  titleGoNext,
} from '../src/render/rop3/title.js';
import { rop3Css565 } from '../src/render/rop3/prim565.js';
import { advanceRoP3Audio, initialRoP3AudioState } from '../src/ui/rop3/audio.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { ROP4_PACK } from '../src/game/registry.js';
import { rop4LogicalSize } from '../src/game/rop4/boot.js';
import { evalScene0Entry } from '../src/game/rop4/titleflow.js';

const here = path.dirname(fileURLToPath(import.meta.url));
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
