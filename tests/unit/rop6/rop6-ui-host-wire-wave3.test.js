// Wave-3 host wiring for Room of Prey 6 (rop6).
//
// The audit helpers already ship in the render/ui modules (and have their own
// art tests); this suite proves src/packs/rop6/index.js actually IMPORTS and
// CALLS every one of them, and that the two host-owned gesture helpers behave:
//
//   P6-UI-03  Form 9 Jigsaw wiring (plan/paint + press/drag/lift/cancel)
//   P6-UI-05  Shop CTA clip rect
//   P6-UI-08  In-game menu rail/Save/Load labels + measured contrast
//   P6-UI-15  Talent gate / skip verb / STOP art / txt slots
//   P6-UI-16  Form 8 live anchor delta + Form 11 Panel-only 0x8000 clear
//   P6-UI-18  Summary film backing fillRect (ARGB alpha)
//   P6-UI-19  CashShop feedback/confirmation notices
//   P6-UI-20  Mission plan anchored rectOf
//   P6-UI-24  Map 133 title mask below the speaker portraits
//   P6-UI-27  QTE verdict art + loop cut counts
//   P6-UI-32  Banner 6 Pause-menu guard
//   P6-UI-R3  Lockpick Form 8 stays uncancellable ([UI-V2-REJECTED-NATIVE])
//
// Painters are not import-safe without a DOM canvas, so the host call shapes
// are checked against the real source; the pure planners are imported and
// called directly.
//
// Run: node --test --test-reporter=dot tests/unit/rop6/rop6-ui-host-wire-wave3.test.js

import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

import {
  ROP6_JIGSAW_CANCEL_SET,
  ROP6_JIGSAW_PIECE_SET,
  ROP6_JIGSAW_SET,
  planRop6JigsawArt,
  planRop6TalentStopAct,
  planRop6TalentText,
} from '../../../src/packs/rop6/render/inplay-art.js';
import {
  ROP6_TIMING_VERDICT_DATA,
  planRoP6TimingWidget,
} from '../../../src/packs/rop6/render/timing-paint.js';
import { rop6TalentTapGate } from '../../../src/packs/rop6/ui/talent-screen.js';
import { rop6InGameMenuRailPlan } from '../../../src/packs/rop6/ui/menus.js';
import {
  rop6CashShopFeedbackForIntent,
  rop6CashShopPurchaseConfirmation,
} from '../../../src/packs/rop6/render/cash-shop-painter.js';
import { rop6MapTitleMaskOps } from '../../../src/packs/rop6/ui/screens.js';
import { rop6PaintTalkExtraOverlayGuarded } from '../../../src/packs/rop6/render/play-overlay.js';

const INDEX_URL = new URL('../../../src/packs/rop6/index.js', import.meta.url);
const INDEX_SRC = fs.readFileSync(INDEX_URL, 'utf8');
const FRAME_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/frame-input.js', import.meta.url), 'utf8');
const HOST_SRC = `${INDEX_SRC}\n${FRAME_SRC}`;
const HUB_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/hub-menus.js', import.meta.url), 'utf8');
const OVERLAYS_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/overlays.js', import.meta.url), 'utf8');
const ASSETS_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/assets-prefetch.js', import.meta.url), 'utf8');
const UI_ART_HOST_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/render/ui-art-host.js', import.meta.url), 'utf8');
const INGAME_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/ingame-menus.js', import.meta.url), 'utf8');
const BOOT_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/boot.js', import.meta.url), 'utf8');
const STATE_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/state.js', import.meta.url), 'utf8');
const MINIGAMES_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/minigames.js', import.meta.url), 'utf8');
const TALENT_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/talent-qte.js', import.meta.url), 'utf8');

/** The exact source between two markers (the end marker must follow the start). */
function sourceSlice(startMarker, endMarker, startAt = 0, src = INDEX_SRC) {
  const start = src.indexOf(startMarker, startAt);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `missing end marker: ${endMarker}`);
  assert.ok(end > start, `${startMarker} must precede ${endMarker}`);
  return src.slice(start, end);
}

/** All imported names from one module specifier (import blocks may be multi-line). */
function importedFrom(modulePath) {
  const blocks = [...HOST_SRC.matchAll(/^import\s+([\s\S]*?)\s+from\s+'([^']+)';/gm)];
  return blocks.filter((m) => m[2] === modulePath).map((m) => m[1]).join('\n');
}

/** Evaluate one extracted host helper with recording stubs. */
function vmHelper(source, globals, name) {
  const ctx = vm.createContext(globals);
  vm.runInContext(`${source}\nglobalThis.${name} = ${name};`, ctx);
  return ctx;
}

test('wave-3 imports every audit hook from its owning module', () => {
  const owners = new Map([
    ['./render/inplay-art.js', MINIGAMES_SRC + TALENT_SRC],
    ['./ui/talent-screen.js', TALENT_SRC],
    ['./render/timing-paint.js', TALENT_SRC],
    ['./render/play-overlay.js', INGAME_SRC + OVERLAYS_SRC],
    ['./ui/menus.js', INGAME_SRC],
    ['./render/cash-shop-painter.js', HUB_SRC],
    ['./ui/screens.js', HOST_SRC],
  ]);
  const expected = [
    ['./render/inplay-art.js', ['planRop6JigsawArt', 'paintRop6JigsawArt', 'planRop6TalentStopAct', 'planRop6TalentText']],
    ['./ui/talent-screen.js', ['rop6TalentTapGate']],
    ['./render/timing-paint.js', ['ROP6_TIMING_VERDICT_DATA']],
    ['./render/play-overlay.js', ['rop6PaintTalkExtraOverlayGuarded']],
    ['./ui/menus.js', ['rop6InGameMenuRailPlan']],
    ['./render/cash-shop-painter.js', ['rop6CashShopFeedbackForIntent', 'rop6CashShopPurchaseConfirmation']],
    ['./ui/screens.js', ['rop6MapTitleMaskOps']],
  ];
  for (const [mod, names] of expected) {
    const owner = owners.get(mod);
    assert.ok(owner && owner.includes(mod.slice(2)), `the owning host must import from ${mod}`);
    for (const name of names) {
      assert.match(owner, new RegExp(`\\b${name}\\b`), `${name} must be imported from ${mod}`);
    }
  }
});

test('P6-UI-08: the pause rail paints the planned bottom caption plate, not the icon band', () => {
  const menu = sourceSlice('const rop6VpfMenuArtPaint = (sx6, sy6) => {', "// [p6-VPF] F3: the open mode's form bytes + cascade", 0, INGAME_SRC);
  assert.match(menu, /const plateH = op\.plateH \?\? \(op\.area === 'save' \|\| op\.area === 'load' \? 28 : 32\);/u);
  assert.match(menu, /const plateW = Math\.min\(op\.w, op\.area === 'save' \|\| op\.area === 'load' \? 92 : 122\);/u);
  assert.match(menu, /const plateY = op\.plateY \?\? \(op\.y - plateH \/ 2\);/u);
  assert.match(menu, /ctx2d\.fillRect\(op\.x - plateW \/ 2, plateY, plateW, plateH\);/u);
  assert.doesNotMatch(menu, /op\.y - 16, pillW, 32/u, 'the old icon-covering pill is gone');
});

test('P6-UI-33: Episode entry resets the side page/selection and the overview never drops %', () => {
  const enter = sourceSlice('c.rop6EnterEpisode = () => {', 'c.rop6QueueHubScreen = (screen', 0, HUB_SRC);
  assert.match(enter, /hostState\.hub\.episodeSidePage = 0;/u, 'reopening lands on the main page');
  assert.match(enter, /hostState\.hub\.episodeSelected = -1;/u, 'selection resets to the wiring default');
  assert.match(enter, /c\.rop6EpSc\.setFirstItem\(0\);/u);
  const states = sourceSlice('const snapProgress = String(snap.progress ?? 0);', "640, 84, 26, '#cfe3ff'", 0, MINIGAMES_SRC);
  assert.match(states, /endsWith\('%'\) \? '' : '%'/u, 'never doubles an existing percent sign');
  assert.doesNotMatch(INGAME_SRC, /\$\{t\.str\}%/u, 'no painter appends a second % to a formatted string');
});

test('P6-UI-21/22: collection mode cards and the character portrait/rate plate are wired', () => {
  const collection = sourceSlice('const rop6VpfModeCollectionPaint = (mf, sx, sy) => {', 'const rop6WarmCostumePortraitLayers = (layers) => {', 0, INGAME_SRC);
  assert.match(collection, /oo\.boxRect/u);
  assert.match(collection, /oo\.boxActive \? '#2c3a4e' : '#1a202c'/u);
  assert.match(collection, /ctx2d\.strokeStyle = '#607288';/u);
  assert.match(collection, /endsWith\('-claim'\) \? 0xfff4fbff/u, 'claim CTA stays white');
  const portrait = sourceSlice('const rop6CostumeLayerImageSet = (p) => {', 'const rop6VpfModeCostumePaint = (mf, sx, sy) => {', 0, INGAME_SRC);
  assert.match(portrait, /screen\.previewPlan\(\{ spriteSetOf/u);
  assert.match(portrait, /rop6Vpf2EnsureSet\(p\.baseSet\)/u);
  assert.match(portrait, /for \(const l of screen\.catalogModel\?\.layers \?\? \[\]\) if \(Number\.isInteger\(l\?\.baseSet\)\) rop6Vpf2EnsureSet\(l\.baseSet\);/u);
  assert.match(portrait, /Number\.isInteger\(p\?\.matchedSet\)/u, 'matchedSet is already the layer imageSetNo (m.imgSet)');
  assert.doesNotMatch(portrait, /rop6SpriteMap\.get\(p\.matchedSet\)/u, 'matchedSet must not be re-indexed as a sprite set id');
  assert.match(portrait, /ctx2d\.fillRect\(130, 6, 332, 724\);/u, 'portrait panel paints an opaque backdrop inside clip');
  assert.match(portrait, /rop6Vpf2EnsureImage\(iset, pt\.image\)/u);
  assert.match(portrait, /ctx2d\.rect\(130, 6, 332, 724\);/u);
  assert.match(portrait, /ctx2d\.translate\(295, 720\);/u);
  assert.match(portrait, /ctx2d\.scale\(0\.84, 0\.84\);/u);
  const costume = sourceSlice('const rop6VpfModeCostumePaint = (mf, sx, sy) => {', '// [p6-VPF] F3: dispatch the open mode', 0, INGAME_SRC);
  assert.match(costume, /rop6VpfCharacterPortrait\(screen\);/u);
  assert.match(costume, /oo\.area === 'rate'/u);
  assert.match(costume, /ctx2d\.fillRect\(180, 732, 288, 36\);/u);
  assert.match(costume, /ctx2d\.fillStyle = '#141a22';/u);
});

test('P6-UI-03: jigsaw art is planned, painted, published and cover-tested like every in-play form', () => {
  const jigsaw = sourceSlice(
    'const rop6Vpf2PaintJigsaw = (snap, mount) => {',
    'const rop6Vpf2MgVisible = (game, snap) => {',
    0,
    MINIGAMES_SRC,
  );
  assert.match(jigsaw, /planRop6JigsawArt\(snap, \{/u);
  assert.match(jigsaw, /bg: rop6MgRect\(mount, 'm_pnlBGSkinArea'\)/u);
  assert.match(jigsaw, /cancel: rop6MgRect\(mount, 'm_pnlTouch_CancelBtn'\)/u);
  assert.match(jigsaw, /board: rop6MgRect\(mount, 'm_pnlPuzzleArea'\)/u);
  assert.match(jigsaw, /playground: rop6MgRect\(mount, 'm_pnlPlayGround'\)/u);
  assert.match(jigsaw, /\}, c\.vpf2\.frame\);/u);
  assert.match(jigsaw, /for \(const s of jplan\.missingSets\) rop6Vpf2EnsureSet\(s\);/u);
  assert.match(jigsaw, /paintRop6JigsawArt\(rop6PaintCtxOf\(ctx2d\), jplan, rop6Vpf2Host\(\)\)/u);
  assert.match(jigsaw, /rop6DsSet\('rop6Vpf2Mg', `jigsaw:/u);
  assert.match(jigsaw, /rop6DsSet\('rop6Vpf2MgKeys'/u);
  assert.match(jigsaw, /return jcover;/u);
});

test('P6-UI-03: jigsaw tap routes the cancel twin to its linked close sound and model cancel', () => {
  const source = sourceSlice(
    'const rop6MgTapJigsaw = (mount, down, up, trail) => {',
    'const rop6MgTapAt = (ux, uy) => {',
    0,
    MINIGAMES_SRC,
  );
  const calls = [];
  const ctx = vmHelper(source, {
    ROP6_MG_FORM: { jigsaw: 9 },
    rop6MgRect: (mount, name) => (name === 'm_pnlTouch_CancelBtn' ? mount.cancel : null),
    rop6UiSoundLinked: (...args) => calls.push(['sound', ...args]),
    rop6MgFeed: (...args) => calls.push(['feed', ...args]),
  }, 'rop6MgTapJigsaw');
  const cancel = { x: 900, y: 600, w: 100, h: 50 };
  const leg = ctx.rop6MgTapJigsaw({ cancel }, { x: 910, y: 610 }, { x: 990, y: 640 }, []);
  assert.equal(leg, 'minigame:jigsaw:cancel');
  assert.deepEqual(calls, [['sound', 8, 'm_pnlTouch_CancelBtn'], ['feed', 'cancel']]);
});

test('P6-UI-03: jigsaw drag feeds press -> intermediate trail -> release -> lift', () => {
  const source = sourceSlice(
    'const rop6MgTapJigsaw = (mount, down, up, trail) => {',
    'const rop6MgTapAt = (ux, uy) => {',
    0,
    MINIGAMES_SRC,
  );
  const calls = [];
  const ctx = vmHelper(source, {
    ROP6_MG_FORM: { jigsaw: 9 },
    rop6MgRect: () => null,
    rop6UiSoundLinked: (...args) => calls.push(['sound', ...args]),
    rop6MgFeed: (...args) => calls.push(['feed', ...args]),
  }, 'rop6MgTapJigsaw');
  const leg = ctx.rop6MgTapJigsaw({ cancel: null }, { x: 10, y: 20 }, { x: 50, y: 60 }, [{ x: 10, y: 20 }, { x: 30, y: 40 }]);
  assert.equal(leg, 'minigame:jigsaw:move');
  assert.deepEqual(calls, [
    ['feed', 'press', 10, 20],
    ['feed', 'dragTo', 30, 40],
    ['feed', 'dragTo', 50, 60],
    ['feed', 'lift'],
  ]);
});

test('P6-UI-03: the tap router mounts form 9 and no longer answers no-path', () => {
  const tapAt = sourceSlice('const rop6MgTapAt = (ux, uy) => {', 'const rop6MgPublish = (snap) => {', 0, MINIGAMES_SRC);
  assert.match(tapAt, /if \(game === 'jigsaw'\) \{/u);
  assert.match(tapAt, /const mount = rop6MgMount\(ROP6_MG_FORM\.jigsaw\);/u);
  assert.match(tapAt, /if \(!mount\) return 'minigame:jigsaw:forms-pending';/u);
  assert.match(tapAt, /return rop6MgTapJigsaw\(mount, down, up, trail\);/u);
  assert.doesNotMatch(tapAt, /jigsaw:no-path/u);
});

test('P6-UI-03: jigsaw publishes board/playground/cancel/pieces and paints fallbacks', () => {
  const publish = sourceSlice('const rop6MgPublishJigsaw = (snap, parts) => {', 'const ROP6_MG_PUBLISH = {', 0, MINIGAMES_SRC);
  assert.match(MINIGAMES_SRC, /jigsaw: \(snap, parts\) => rop6MgPublishJigsaw\(snap, parts\)/u);
  assert.match(publish, /rop6MgRectPart\(mount, 'm_pnlPuzzleArea', 'board'\)/u);
  assert.match(publish, /rop6MgRectPart\(mount, 'm_pnlPlayGround', 'playground'\)/u);
  assert.match(publish, /rop6MgRectPart\(mount, 'm_pnlTouch_CancelBtn', 'CancelBtn'\)/u);
  assert.match(publish, /parts\.push\(`pieces:/u);
  const paint = sourceSlice('const rop6MgPaintJigsaw = (snap, vpf2, cellPaint) => {', 'const ROP6_MG_PAINTERS = {', 0, MINIGAMES_SRC);
  assert.match(paint, /cellPaint\(board, 'BOARD'\)/u);
  assert.match(paint, /!vpf2\.drew\('jigsawBg'\)/u);
  assert.match(paint, /!vpf2\.drew\(`jigsawPiece\$\{p\.id\}`\)/u);
  assert.match(paint, /!vpf2\.skip\('jigsawCancel', cc\.x \+ cc\.w \/ 2, cc\.y \+ cc\.h \/ 2\)/u);
});

test('P6-UI-03: planRop6JigsawArt keeps the staged sets and the 50% intro dim', () => {
  const plan = planRop6JigsawArt(
    { pieces: [{ id: 0, x: 10, y: 20, w: 100, h: 75, placed: false, order: 0 }], pieceSet: ROP6_JIGSAW_PIECE_SET, mode: 3 },
    { bg: { x: 0, y: 0, w: 100, h: 100 }, cancel: { x: 900, y: 600, w: 50, h: 50 } },
  );
  assert.deepEqual(plan.missingSets, [ROP6_JIGSAW_SET, ROP6_JIGSAW_PIECE_SET, ROP6_JIGSAW_CANCEL_SET]);
  assert.deepEqual(plan.sprites.map((s) => s.key), ['jigsawBg', 'jigsawPiece0', 'jigsawCancel']);
  assert.equal(plan.dim, 0.5);
});

test('P6-UI-16: form-8 shift is read live from the mounted m_pnlBackGround', () => {
  const source = sourceSlice('const rop6MgForm8Off = () => {', 'const rop6MgHitNamed = (mount, x, y) => {', 0, MINIGAMES_SRC);
  const mount = { byName: new Map([['m_pnlBackGround', { rect: { x: 248, y: 369, w: 10, h: 10 } }]]) };
  const live = vmHelper(source, { rop6MgMount: () => mount, rop6MgRect: () => ({ x: 639, y: 383, w: 1117, h: 694 }) }, 'rop6MgForm8Off');
  assert.deepEqual({ ...live.rop6MgForm8Off() }, { x: 391, y: 14 });
  const missing = vmHelper(source, { rop6MgMount: () => null, rop6MgRect: () => null }, 'rop6MgForm8Off');
  assert.deepEqual({ ...missing.rop6MgForm8Off() }, { x: 639, y: 383 });
});

test('P6-UI-16: the snapshot and the pick stream both use the live delta', () => {
  const snapshot = sourceSlice('const rop6MgSnapshot = () => {', 'const rop6MgFeed = (action, ...args) => {', 0, MINIGAMES_SRC);
  assert.match(snapshot, /const off8 = rop6MgForm8Off\(\);/u);
  assert.match(snapshot, /r\.x \+ off8\.x/u);
  assert.match(snapshot, /out\.posY = out\.posY \+ off8\.y/u);
  const pick = sourceSlice('const rop6MgTapPick = (down, up, trail) => {', '  Object.assign(c, { rop6MgTapRoll, rop6MgTapDial, rop6MgTapPick });', 0, MINIGAMES_SRC);
  assert.match(pick, /const off8 = rop6MgForm8Off\(\);/u);
  assert.match(pick, /Math\.trunc\(down\.x\) - off8\.x/u);
});

test('P6-UI-16: the hit walk keeps authored id-words (BeenHit skips bit15; no clear lane)', () => {
  const hit = sourceSlice('const rop6MgHitNamed = (mount, x, y) => {', 'const rop6MgSnapshot = () => {', 0, MINIGAMES_SRC);
  assert.doesNotMatch(hit, /idWordOf/u, 'no id-word override: authored words reach BeenHit verbatim');
  assert.doesNotMatch(hit, /~0x8000/u, 'no hidden-bit clear: form 42 authored-hidden touch twins stay dead (input rides the m_sg* twins)');
  assert.equal((MINIGAMES_SRC.match(/~0x8000/gu) || []).length, 0, 'no idWord clear in the host');
  assert.match(hit, /formHitAt\(mount\.formAdj \|\| mount\.form, Math\.trunc\(x\), Math\.trunc\(y\)\)/u);
});

test('P6-UI-R3: Lockpick form 8 stays uncancellable (native parity)', () => {
  assert.match(MINIGAMES_SRC, /const ROP6_MG_FORM = \{ lockpick: 8,/u);
  const pick = sourceSlice('const rop6MgTapPick = (down, up, trail) => {', '  Object.assign(c, { rop6MgTapRoll, rop6MgTapDial, rop6MgTapPick });', 0, MINIGAMES_SRC);
  assert.doesNotMatch(pick, /rop6MgFeed\('cancel'\)/u);
  assert.doesNotMatch(pick, /minigame:lockpick:cancel/u);
  assert.doesNotMatch(pick, /m_pnlTouch_CancelBtn/u);
  const tapAt = sourceSlice('const rop6MgTapAt = (ux, uy) => {', 'const rop6MgPublish = (snap) => {', 0, MINIGAMES_SRC);
  assert.match(tapAt, /if \(game === 'lockpick'\) return rop6MgTapPick\(down, up, trail\);/u);
  const publishStart = MINIGAMES_SRC.indexOf('const rop6MgPublishJigsaw = (snap, parts) => {');
  const publishPick = sourceSlice('const rop6MgPublishPick = (snap, parts) => {', 'const rop6MgPublishJigsaw = (snap, parts) => {', 0, MINIGAMES_SRC);
  assert.doesNotMatch(publishPick, /CancelBtn/u);
  const paintStart = MINIGAMES_SRC.indexOf('const rop6MgPaintPick = (snap, vpf2, cellPaint) => {');
  const paintPick = sourceSlice('const rop6MgPaintPick = (snap, vpf2, cellPaint) => {', 'const rop6MgPaintJigsaw = (snap, vpf2, cellPaint) => {', 0, MINIGAMES_SRC);
  assert.doesNotMatch(paintPick, /CancelBtn/u);
  // Behavior: even a tap inside the cancel twin's usual corner only streams.
  const source = sourceSlice('const rop6MgTapPick = (down, up, trail) => {', '  Object.assign(c, { rop6MgTapRoll, rop6MgTapDial, rop6MgTapPick });', 0, MINIGAMES_SRC);
  const feeds = [];
  const ctx = vmHelper(source, {
    rop6MgForm8Off: () => ({ x: 639, y: 383 }),
    rop6MgFeed: (...args) => feeds.push([...args]),
  }, 'rop6MgTapPick');
  const leg = ctx.rop6MgTapPick({ x: 1000, y: 700 }, { x: 1000, y: 700 }, [{ x: 1, y: 1 }, { x: 2, y: 2 }]);
  assert.equal(leg, 'minigame:lockpick:stroke');
  assert.deepEqual(feeds, [['press', 361, 317], ['dragTo', -637], ['lift']]);
  assert.ok(!feeds.some((f) => f[0] === 'cancel'), 'form 8 must never feed cancel');
});

test('P6-UI-15: the talent tap gate keeps non-modal states live and blocks modal ones', () => {
  const live = rop6TalentTapGate({ alive: true, state: 9, tutorial: null, fontPaused: false, eventPaused: false });
  assert.equal(live.blocking, false);
  assert.equal(live.nonModal, true);
  const fading = rop6TalentTapGate({ alive: true, state: 12, tutorial: null, fontPaused: false, eventPaused: false });
  assert.equal(fading.blocking, false);
  assert.equal(fading.nonModal, true);
  assert.equal(rop6TalentTapGate({ alive: true, state: 15, tutorial: null }).blocking, true);
  assert.equal(rop6TalentTapGate({ alive: true, state: 7, tutorial: 2 }).blocking, true);
  assert.equal(rop6TalentTapGate({ alive: true, state: 7, fontPaused: true }).blocking, true);
  assert.equal(rop6TalentTapGate({ alive: true, state: 7, eventPaused: true }).blocking, true);
  assert.equal(rop6TalentTapGate({ alive: false, state: 7 }).blocking, true);
});

test('P6-UI-15: rop6TlTapAt uses the gate and routes the skip twins to the skip verb', () => {
  const tap = sourceSlice('const rop6TlTapPreamble = (pid) => {', '  Object.assign(c, { rop6TlTapAt });', 0, TALENT_SRC);
  assert.match(tap, /rop6TalentTapGate\(v\)/u);
  assert.match(tap, /gate6\.blocking/u);
  assert.match(tap, /v\.skip &&/u);
  assert.match(tap, /rop6TlRect\('_pnlTSkip'\)/u);
  assert.match(tap, /rop6TlRect\('_sgSkipBut'\)/u);
  assert.match(tap, /typeof play\.talentSkip === 'function'/u);
  assert.match(tap, /return `skip:\$\{play\.talentSkip\(\)\.status\}`;/u);
});

test('P6-UI-15: the talent paint wires the STOP art, the text plan and the ppText fallbacks', () => {
  const art = sourceSlice('const rop6Vpf2TalentSprites = (v, mount, getSet) => {', 'const rop6Vpf2PaintTalent = (v) => {', 0, MINIGAMES_SRC);
  assert.match(art, /planRop6TalentStopAct\(v, \{ x: 640, y: 384 \}, v\.talk\?\.stopActCut \?\? c\.tkRun\)/u);
  assert.match(art, /for \(const s of sa\.missingSets\) rop6Vpf2EnsureSet\(s\);/u);
  assert.match(art, /for \(const s of sa\.sprites\) sprites\.push\(s\);/u);
  const paint = sourceSlice('const rop6TlPaintCard = (v, tplanOn, kinds, vpf2) => {', "const rop6QtKinds = new Set(['tab', 'tabRush']);", 0, TALENT_SRC);
  assert.match(paint, /const tplan = planRop6TalentText\(v, rop6TlRect\);/u);
  assert.match(paint, /const tplanOn = !!\(c\.rop6Txt && c\.rop6TxtFontReady\(\)\);/u);
  assert.match(paint, /rop6TxtDraw\(null, \{\s*text: s\.text, slot: s\.slot \?\? 0/u);
  assert.match(paint, /fill: 0xfff2f4f8/u);
  assert.match(paint, /if \(!vpf2\.drew\('talentStopAct'\)\) rop6PpText\('STOP!', 640, 384, 96, '#ffa040'\);/u);
  assert.match(paint, /if \(!tplanOn\) rop6PpText\(run\.text\.slice\(0, shown\)/u);
  assert.match(paint, /if \(!tplanOn\) rop6PpText\(run\.text, a\.x, a\.y, 24/u);
});

test('P6-UI-15: the STOP and text planners expose the staged slots', () => {
  const stop = planRop6TalentStopAct({ alive: true, talk: { stop: { act: true } } }, { x: 640, y: 384 }, 3);
  assert.equal(stop.sprites.length, 1);
  assert.equal(stop.sprites[0].set, 152);
  assert.equal(stop.sprites[0].cut, 3);
  assert.deepEqual(stop.missingSets, [152]);
  assert.equal(planRop6TalentStopAct({ alive: true, talk: { stop: { act: false } } }, { x: 640, y: 384 }, 3).sprites.length, 0);
  const rectOf = (name) => ({ x: 100, y: 200, w: 300, h: 40, name });
  const text = planRop6TalentText({ alive: true, card: { kind: 'start' }, label: 'START', stages: 5, monos: [{ pos: 0, text: 'MONO', alpha: 50 }], talk: { text: 'LINE' } }, rectOf);
  const roles = text.slots.map((s) => s.role);
  assert.ok(roles.includes('card'));
  assert.ok(roles.includes('mono0'));
  assert.ok(roles.includes('talkBody'));
  assert.equal(text.slots.find((s) => s.role === 'card').align, 0x12);
  assert.equal(text.slots.find((s) => s.role === 'talkBody').align, 0x11);
});

test('P6-UI-27: the timing widget renders win/lose verdict art and receives cut counts', () => {
  const source = sourceSlice('const rop6TqTimingPaint = () => {', 'export function createRop6TalentQteHost', 0, TALENT_SRC);
  assert.match(source, /if \(!q \|\| q\.kind !== 'timing' \|\| !q\.state\) \{/u);
  assert.doesNotMatch(source, /q\.verdict !== 0/u);
  for (const role of ['bar', 'track', 'prompt', 'marker', 'result', 'banner']) {
    assert.match(source, new RegExp(`${role}: rop6TqCutCount\\(parsed,`, 'u'), `cut count for ${role}`);
  }
  assert.match(source, /tick: getTkRun\(\),/u);
  assert.match(source, /cutCounts: rop6TqCutCounts\(parsed, q\),/u);
  assert.deepEqual({ ...ROP6_TIMING_VERDICT_DATA.win }, { result: 18, marker: 25 });
  assert.deepEqual({ ...ROP6_TIMING_VERDICT_DATA.lose }, { result: 21, marker: 26 });
  const st = { window: { bound: 1000, step: 10, start: 400, span: 200 }, pos: 500, dir: 1, inWindow: true, phase: 1, verdict: 1, frames: 5 };
  const win = planRoP6TimingWidget(st, { tick: 3, cutCounts: { bar: 1, track: 1, prompt: 1, marker: 4, result: 1, banner: 12 } });
  assert.equal(win.verdict.kind, 'win');
  assert.ok(win.ops.some((o) => o.role === 'result' && o.data === 18));
  const lose = planRoP6TimingWidget({ ...st, verdict: 2 }, { tick: 3 });
  assert.equal(lose.verdict.kind, 'lose');
  assert.ok(lose.ops.some((o) => o.role === 'result' && o.data === 21));
});

test('P6-UI-32: Banner 6 paints through the guarded overlay with the Pause menu state', () => {
  const banner = sourceSlice('c.rop6PaintOverlayBanner = (bn, cellsOf) => {', 'c.rop6TxtOverlays = () => {', 0, OVERLAYS_SRC);
  assert.match(banner, /rop6PaintTalkExtraOverlayGuarded\(rop6UiArtHost\(\), \{ menuOpen: Boolean\(hostState\.ingame\.menu\), formIdx: 5, ops, tick: h\.tkRun \}\)/u);
  assert.doesNotMatch(banner, /rop6PaintTalkExtraOverlay\(rop6UiArtHost\(\), \{ formIdx: 5/u);
  assert.deepEqual(rop6PaintTalkExtraOverlayGuarded(null, { menuOpen: true, formIdx: 5, ops: [], tick: 0 }), []);
});

test('P6-UI-08: the pause rail paints Save/Load only when the corner shows and draws legible ink', () => {
  const menu = sourceSlice('const rop6VpfMenuArtPaint = (sx6, sy6) => {', "// [p6-VPF] F3: the open mode's form bytes + cascade", 0, INGAME_SRC);
  assert.match(menu, /const corner6 = rop6ResolveSaveLoadCorner\(rop6HostState\.ingame\.menu\);/u);
  assert.match(menu, /const rail6 = rop6InGameMenuRailPlan\(\{ rows: scr6\.rows, chrome: scr6\.chrome, activeMode: c\.menuActive \}\);/u);
  assert.match(menu, /op\.area === 'save' && !\(corner6 && corner6\.saveShown\)/u);
  assert.match(menu, /op\.area === 'load' && !\(corner6 && corner6\.loadShown\)/u);
  assert.match(menu, /ctx2d\.fillStyle = rop6PpCss\(op\.bg\);/u);
  assert.match(menu, /rop6TxtDraw\(null, \{ text: op\.str/u);
  assert.match(menu, /rop6PpText\(op\.str, op\.x, op\.y, 22, op\.color, 'center'\)/u);
  const plan = rop6InGameMenuRailPlan({});
  assert.equal(plan.ops.length, 7, '5 rail rows + save + load');
  assert.equal(plan.ops.find((o) => o.area === 'save').str, '저장');
  assert.equal(plan.ops.find((o) => o.area === 'load').str, '로드');
  assert.ok(plan.contrast.rail >= 4.5, `rail contrast ${plan.contrast.rail}`);
  assert.ok(plan.contrast.save >= 4.5, `save contrast ${plan.contrast.save}`);
  assert.ok(plan.contrast.load >= 4.5, `load contrast ${plan.contrast.load}`);
});

test('P6-UI-18: the Summary paint target honours the ARGB alpha byte on fillRect', () => {
  const summary = sourceSlice('const rop6VpfModeSummaryPaint = (mf, sx, sy) => {', 'const rop6VpfModeCollectionPaint = (mf, sx, sy) => {', 0, INGAME_SRC);
  assert.match(summary, /fillRect: \(x, y, w, h, argb\) => \{/u);
  assert.match(summary, /const a = \(argb >>> 24\) \/ 255;/u);
  assert.match(summary, /ctx2d\.globalAlpha = a;/u);
  assert.match(summary, /ctx2d\.restore\(\);/u);
});

test('P6-UI-20: the Mission plan gets the anchored form-18 rectOf and the blob fallback', () => {
  const mission = sourceSlice('const rop6VpfModeMissionPaint = (mf, sx, sy) => {', 'const rop6VpfModeSummaryPaint = (mf, sx, sy) => {', 0, INGAME_SRC);
  assert.match(mission, /const rectOf = \(off\) => mf\.adj\?\.get\(off\) \|\| null;/u);
  assert.match(mission, /planRoP6MissionPaint\(screen, \{ alpha: 100, indent, rectOf \}\)/u);
  assert.match(mission, /rop6VpfModeBlitAt\(mf, off, x, y\)/u);
});

test('P6-UI-05: shop sprite ops honour op.clip through the paint-context proxy', () => {
  const proxy = sourceSlice('const rop6PaintCtxOf = (ctx) => {', "fetchBytes6('blobs/sprite.png/1_135.bin')", 0, ASSETS_SRC);
  assert.match(proxy, /typeof v === 'function' \? v\.bind\(t\) : v/u, 'the proxy binds every canvas method');
  const shop = sourceSlice('const ROP6_VPF2_SHOP_FORM = {', 'const rop6MgPaint = (snap) => {', 0, MINIGAMES_SRC);
  assert.match(shop, /const rop6Vpf2ShopClip = \(op\) => \(op\.clip &&/u);
  assert.match(shop, /const clip5 = rop6Vpf2ShopClip\(op\);/u);
  assert.match(shop, /Number\.isFinite\(n\)/u);
  assert.match(shop, /pctx\.save\(\);/u);
  assert.match(shop, /pctx\.beginPath\(\);/u);
  assert.match(shop, /pctx\.rect\(clip5\.x, clip5\.y, clip5\.w, clip5\.h\);/u);
  assert.match(shop, /pctx\.clip\(\);/u);
  assert.match(shop, /pctx\.restore\(\);/u);
});

test('P6-UI-31: an empty animated shop frame retries cut 0 and never stamps the stand-in', () => {
  const shop = sourceSlice('const ROP6_VPF2_SHOP_FORM = {', 'const rop6MgPaint = (snap) => {', 0, MINIGAMES_SRC);
  assert.match(shop, /if \(res\.drawn === 0 && art\.cut !== 0\) res = blitList\(\[\{ key: op\.name, set: art\.set, data: art\.data, cut: 0,/u);
  assert.match(shop, /return res\.drawn > 0 \|\| Boolean\(getSet\(art\.set\)\);/u, 'a loaded set always owns its pixels');
});

test('P6-UI-24: the Talk-2 skip pill and label stay inside the 1272 px edge', () => {
  const at = UI_ART_HOST_SRC.indexOf('const sr = { ...r, w: Math.max(1, Math.min(r.w, 1272 - r.x)) };');
  assert.notEqual(at, -1, 'skip rect clamp missing');
  assert.match(UI_ART_HOST_SRC, /rop6TalkSkipLabelOps\(\{ \[sp\.cell\]: sr \}\)/u);
  assert.match(UI_ART_HOST_SRC, /ctx2d\.fillRect\(sr\.x \+ padX, sr\.y \+ padY,/u);
});

test('P6-UI-14: Form 54 bar labels are baked and hidden BGBtn is skipped cleanly', () => {
  assert.doesNotMatch(UI_ART_HOST_SRC, /drawTheaterBar54Labels/u);
  assert.doesNotMatch(UI_ART_HOST_SRC, /id === 54 && !state\.editMode\) ink/u);
  assert.match(UI_ART_HOST_SRC, /if \(C\.cat === 1 \? !live : mode === 1\) continue;/u);
});

test('P6-UI-19: CashShop buy/help/refused/close set feedback & confirmation, and the plan reads them', () => {
  const intent = sourceSlice('c.ROP6_CI_INTENT_HANDLERS = Object.freeze({', 'c.rop6CiTap = (dx, dy) => {', 0, HUB_SRC);
  assert.match(intent, /hs\.confirmation = rop6CashShopPurchaseConfirmation\(bought\)/u);
  assert.match(intent, /hs\.feedback = null;/u);
  assert.match(intent, /hs\.feedback = rop6CashShopFeedbackForIntent\(it\);/u);
  assert.match(intent, /hs\.feedback = null; hs\.confirmation = null;/u);
  const paint = sourceSlice('c.rop6CiPaint = () => {', 'c.rop6HubEnsure = () => {', 0, HUB_SRC);
  assert.match(paint, /feedback: hs\.feedback, confirmation: hs\.confirmation/u);
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'cashshop-help' }), 'help');
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'cashshop-refused', name: 'coupon' }), 'coupon');
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'cashshop-refused', name: 'free' }), 'free');
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'shop-select' }), null);
  assert.equal(rop6CashShopPurchaseConfirmation({ bought: { grant: 1500 } }), '1,500포인트 구입 완료');
  assert.equal(rop6CashShopPurchaseConfirmation({}), null);
});

test('P6-UI-24: map 133 paints the title mask right before the speaker portraits', () => {
  const maskAt = FRAME_SRC.indexOf('const mapMaskPlan = rop6MapTitleMaskOps');
  assert.notEqual(maskAt, -1, 'map-title mask plan missing');
  const portraitAt = FRAME_SRC.indexOf('rop6PaintScenePortraitLayer(sv);', maskAt);
  assert.ok(portraitAt > maskAt, 'the mask must paint before the portraits');
  assert.match(FRAME_SRC, /play\.fieldState\?\.\(\)\?\.fieldNo === 133/u);
  assert.match(FRAME_SRC, /rop6MapTitleMaskOps\(\{ x: 300, y: 310, w: 680, h: 120 \}, \[\{ x: 320, y: 40, w: 640, h: 728 \}\]\)/u);
  const mask = sourceSlice('const mapMaskPlan = rop6MapTitleMaskOps', 'const rop6EnsureBaseSet =', 0, FRAME_SRC);
  assert.match(mask, /if \(m\.op !== 'mask'\) continue;/u);
  assert.match(mask, /ctx2d\.fillStyle = m\.fill;/u);
  assert.match(mask, /ctx2d\.fillRect\(m\.rect\.x, m\.rect\.y, m\.rect\.w, m\.rect\.h\);/u);
  const plan = rop6MapTitleMaskOps({ x: 300, y: 310, w: 680, h: 120 }, [{ x: 320, y: 40, w: 640, h: 728 }]);
  const masks = plan.ops.filter((o) => o.op === 'mask');
  assert.equal(masks.length, 1);
  assert.equal(masks[0].z, 1);
  assert.match(masks[0].fill, /^rgba\(8,10,14,0\.88\)$/u);
  assert.equal(plan.overlaps.length, 1, 'the portrait rect covers the title card');
});

test('wave-4B2: settled steady blit + Form 36 fade + back sound wire through the host lanes', () => {
  // Assets host owns the settle-aware blit (raw blit stays surface-local).
  assert.match(ASSETS_SRC, /rop6SettledSteady/u);
  assert.match(ASSETS_SRC, /const rop6VpfSettledBlit =/u);
  assert.match(ASSETS_SRC, /blitSettled: h\.rop6VpfSettledBlit/u);
  // In-game menu + mission lanes settle on their form ages.
  const menuArt = sourceSlice('const rop6VpfMenuArtPaint', 'const rop6VpfMenuRailPaint', 0, INGAME_SRC);
  assert.match(menuArt, /rop6VpfSettledBlit/u);
  assert.match(menuArt, /rop6VpfTickFor\('menu'\)/u);
  assert.match(INGAME_SRC, /rop6VpfTickFor\('hud'\)/u, 'HUD paint reads its own form age');
  assert.match(INGAME_SRC, /paintRop6FadeOverlay/u);
  // Form 36 fade lanes live in shared host state (479 mainmenu / 481 ingame).
  assert.match(STATE_SRC, /ROP6_FADE_FORM_ID = 36/u);
  assert.match(STATE_SRC, /mainmenu: 479, ingame: 481/u);
  assert.match(STATE_SRC, /export function rop6NoteFadeOpen/u);
  assert.match(STATE_SRC, /export function paintRop6FadeOverlay/u);
  assert.match(HUB_SRC, /rop6NoteFadeOpen\(hostState, 'mainmenu'/u);
  assert.match(HUB_SRC, /paintRop6FadeOverlay/u);
  // Device back sounds backbtn_common on the pause + subscreen back lanes.
  const escapeClose = sourceSlice('c.rop6CloseOverlayForEscape =', 'c.syncOverlayFormStack =', 0, OVERLAYS_SRC);
  assert.match(escapeClose, /backbtn_common/u);
  const stepBack = sourceSlice('c.rop6StepBackSubscreen =', 'c.syncHubFormStack =', 0, HUB_SRC);
  assert.match(stepBack, /backbtn_common/u);
  // Title drawList settles appear->steady and clips to ancestor panels.
  assert.match(BOOT_SRC, /rop6TitleSettledFor/u);
  assert.match(BOOT_SRC, /rop6SettledSteady\(plan\.slots, 1, tick/u);
  assert.match(BOOT_SRC, /__rop6SpriteQueue/u);
});
