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
import {
  createRop6IngameMenusHost,
  rop6IngameEntryGuideReady,
  rop6PauseModeGuideKind,
  rop6PlayFieldTransitionBusy,
} from '../../../src/packs/rop6/host/ingame-menus.js';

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
const PLAY_SESSION_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/play-session.js', import.meta.url), 'utf8');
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
  const banner = sourceSlice('c.rop6PaintOverlayBanner = (bn, cellsOf) => {', 'c.rop6PaintSkipUiOverlay = () => {', 0, OVERLAYS_SRC);
  const flatBanner = banner.replace(/\s+/gu, ' ');
  assert.match(flatBanner, /rop6PaintTalkExtraOverlayGuarded\(rop6UiArtHost\(\), \{ menuOpen: Boolean\(hostState\.ingame\.menu\), formIdx: 5, ops, tick: bn\.banner\.age, exitTick: bn\.banner\.exitTick, \}\)/u);
  assert.doesNotMatch(flatBanner, /rop6PaintTalkExtraOverlay\(rop6UiArtHost\(\), \{ formIdx: 5/u);
  assert.doesNotMatch(flatBanner, /tick: h\.tkRun\b/u, 'the measured banner age replaces the global tick');
  assert.deepEqual(rop6PaintTalkExtraOverlayGuarded(null, { menuOpen: true, formIdx: 5, ops: [], tick: 0, exitTick: 0 }), []);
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

test('wave-4B2: settled steady blit + Form 36 entry guides + back sound wire through the host lanes', () => {
  // Assets host owns the settle-aware blit (raw blit stays surface-local).
  assert.match(ASSETS_SRC, /rop6SettledSteady/u);
  assert.match(ASSETS_SRC, /const rop6VpfSettledBlit =/u);
  assert.match(ASSETS_SRC, /blitSettled: h\.rop6VpfSettledBlit/u);
  // In-game menu + mission lanes settle on their form ages.
  const menuArt = sourceSlice('const rop6VpfMenuArtPaint', 'const rop6VpfMenuRailPaint', 0, INGAME_SRC);
  assert.match(menuArt, /rop6VpfSettledBlit/u);
  assert.match(menuArt, /rop6VpfTickFor\('menu'\)/u);
  assert.match(INGAME_SRC, /rop6VpfTickFor\('hud'\)/u, 'HUD paint reads its own form age');
  // Legacy Form 36 fade lanes stay in shared host state for offline analysis.
  assert.match(STATE_SRC, /ROP6_FADE_FORM_ID = 36/u);
  assert.match(STATE_SRC, /mainmenu: 479, ingame: 481/u);
  assert.match(STATE_SRC, /export function rop6NoteFadeOpen/u);
  assert.match(STATE_SRC, /export function paintRop6FadeOverlay/u);
  // Live entries open the Form 36 tutorial guides instead of the automatic fade.
  assert.match(HUB_SRC, /openRop6EntryModal\(hostState, canvas, boot\.tables, h\.play, 'mainmenu', \{\}\)/u);
  assert.match(HUB_SRC, /openRop6EntryModal\(hostState, canvas, boot\.tables, h\.play, 'collection', hostState\.hub\.screen\)/u);
  assert.match(INGAME_SRC, /openRop6EntryModal\(/u);
  assert.match(INGAME_SRC, /'ingame',\s*ingameState\.entryGuideToken/u);
  assert.match(INGAME_SRC, /rop6PauseModeGuideKind\(rop6HostState\.ingame\.menuMode\)/u, 'pause guides resolve through one helper');
  assert.match(INGAME_SRC, /guideKind,\s*rop6HostState\.ingame\.menuMode,/u, 'pause guides keep the menuMode owner');
  assert.match(INGAME_SRC, /ingameState\.entryGuideToken = \{\}/u);
  assert.match(PLAY_SESSION_SRC, /ingame\.entryGuideToken = \{\}/u);
  assert.doesNotMatch(HUB_SRC, /paintRop6FadeOverlay/u);
  assert.doesNotMatch(HUB_SRC, /rop6NoteFadeOpen\(hostState, 'mainmenu'/u);
  assert.doesNotMatch(INGAME_SRC, /paintRop6FadeOverlay/u);
  assert.doesNotMatch(INGAME_SRC, /rop6NoteFadeOpen/u);
  assert.doesNotMatch(PLAY_SESSION_SRC, /rop6NoteFadeOpen/u);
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

test('entry guides: episode opens with a fresh owner and direct taps stay guarded', () => {
  assert.match(STATE_SRC, /entryEpisodeOwner: null,/u, 'the episode owner starts empty');
  const enter = sourceSlice('c.rop6EnterEpisode = () => {', 'c.rop6QueueHubScreen = (screen', 0, HUB_SRC);
  assert.match(enter, /h\.mode = 'episode';/u);
  const ownerAt = enter.indexOf('hostState.hub.entryEpisodeOwner = {};');
  const openAt = enter.indexOf("openRop6EntryModal(hostState, canvas, boot.tables, h.play, 'episode', hostState.hub.entryEpisodeOwner)");
  assert.ok(ownerAt >= 0 && openAt > ownerAt, 'a fresh owner is created before the episode guide opens');
  const entryTaps = sourceSlice('c.rop6PpEpisodeFireStart = () => {', 'c.rop6PpTapSideRow = (x, y) => {', 0, HUB_SRC);
  assert.match(entryTaps, /hasRop6EntryModal\(hostState\)/u);
  assert.match(entryTaps, /c\.rop6PpTapEpisodeEntry = \(kind\) => \{\s*if \(hasRop6EntryModal\(hostState\)\)/u);
  const pointerUp = sourceSlice('c.rop6EpPointerUp = (dp) => {', '};\n}\n\n/**\n * @param {any} c\n */\nfunction installHubOptionsPaint', 0, HUB_SRC);
  assert.match(pointerUp, /hasRop6EntryModal\(hostState\)/u);
  assert.match(pointerUp, /c\.rop6Ep\.gesture = null;/u, 'a blocked release drops the stale gesture');
  const stepBack = sourceSlice('c.rop6StepBackSubscreen = () => {', 'c.syncHubFormStack = () => {', 0, HUB_SRC);
  assert.match(stepBack, /if \(hasRop6EntryModal\(hostState\)\) return;/u, 'back stays inert under the guide');
  const pauseOpen = sourceSlice('const rop6PpMenuOpenMode = (row) => {', 'function installMenuModeTap(c) {', 0, INGAME_SRC);
  assert.match(pauseOpen, /rop6PauseModeGuideKind\(rop6HostState\.ingame\.menuMode\)/u, 'pause guides resolve through one helper');
  assert.match(pauseOpen, /guideKind,\s*rop6HostState\.ingame\.menuMode,/u, 'mission reuses the collection owner pattern');
});

test('entry guides: costume opens only from a real Costume view or a true tab switch', () => {
  const entryImport = /import \{ hasRop6EntryModal, openRop6CostumeTabGuide, openRop6EntryModal \} from '\.\/entry-modal\.js';/u;
  assert.match(HUB_SRC, entryImport, 'the hub imports the shared costume tab guide');
  assert.match(INGAME_SRC, entryImport, 'the pause lane imports the shared costume tab guide');
  const hubOpen = sourceSlice('c.rop6HubOpenCharacter = (deps, opts = {}) => {', 'c.rop6HubOpenRecommend = () => {', 0, HUB_SRC);
  assert.match(hubOpen, /mode: opts\?\.mode \?\? 1,/u, 'the direct helper default stays Costume');
  assert.match(hubOpen, /screen\?\.mode === 1\) \{\s*openRop6EntryModal\(hostState, canvas, boot\.tables, h\.play, 'costume', hostState\.hub\.screen\)/u);
  const mainmenuOpen = sourceSlice("if (it.type === 'mainmenu-open') {", "if (it.type === 'mainmenu-continue') {", 0, HUB_SRC);
  assert.match(mainmenuOpen, /c\.rop6HubOpenScreen\('character', \{ mode: 0 \}\)/u, 'the MainMenu intent opens in the Info tab');
  assert.match(HUB_SRC, /c\.rop6HubOpenScreen\('character', \{ mode: 1 \}\)/u, 'the shop intent keeps its Costume open');
  const hubTap = sourceSlice('c.rop6PpCostumeTap = (dx, dy) => {', 'c.rop6PpEventTap = (dx, dy) => {', 0, HUB_SRC);
  assert.match(hubTap, /if \(hasRop6EntryModal\(hostState\)\) return \{ refusal: 'rop6-entry-guide-active' \};/u);
  assert.match(hubTap, /const t = rop6HandleCostumeTapWithPopup\(hs\.screen, dx, dy/u, 'the hub passes the real tap result onward');
  assert.match(hubTap, /hostState\.hub\.screen === hs\) \{\s*openRop6CostumeTabGuide\(hostState, canvas, boot\.tables, h\.play, hs, t\)/u);
  assert.doesNotMatch(hubTap, /beforeMode|switched|\{ costumeTab: true \}/u, 'no local switch logic or seventh argument remains');
  const deps = sourceSlice('const rop6PpMenuRouterDeps = () => {', 'const rop6PpMenuModeHitsSummary', 0, INGAME_SRC);
  assert.match(deps, /mode: 0,[^\n]*\n\s*\.\.\.\(d\.costume \?\? \{\}\)/u, 'pause deps default to Info before caller overrides');
  const pauseOpen = sourceSlice('const rop6PpMenuOpenMode = (row) => {', 'function installMenuModeTap(c) {', 0, INGAME_SRC);
  assert.match(pauseOpen, /rop6PauseModeGuideKind\(rop6HostState\.ingame\.menuMode\)/u, 'pause guides resolve through one helper');
  assert.match(pauseOpen, /guideKind,\s*rop6HostState\.ingame\.menuMode,/u, 'the costume guide keeps the menuMode owner');
  const pauseTap = sourceSlice('const rop6PpMenuModeTapCharacter = (scr, dx, dy) => {', 'const rop6PpMenuModeTapCollectionRoute', 0, INGAME_SRC);
  assert.match(pauseTap, /const t = rop6HandleCostumeTapWithPopup\(scr, dx, dy/u, 'the pause lane passes the real tap result onward');
  assert.match(pauseTap, /rop6HostState\.ingame\.menuMode\?\.screen === scr/u, 'a replaced owner never opens a stale guide');
  assert.match(pauseTap, /openRop6CostumeTabGuide\(\s*rop6HostState,\s*canvas,\s*c\.boot\?\.tables \?\? null,\s*c\.play,\s*rop6HostState\.ingame\.menuMode,\s*t,/u);
  assert.doesNotMatch(pauseTap, /beforeMode|switched|\{ costumeTab: true \}/u, 'no local switch logic or seventh argument remains');
  assert.doesNotMatch(`${HUB_SRC}\n${INGAME_SRC}`, /costumeTab: true/u, 'ordinary entry calls keep six arguments');
});

/**
 * Build a minimal rig for ingame guide readiness checks.
 * @param {any} [playOverrides]
 * @param {any} [ingameOverrides]
 * @param {any} [overlayOverrides]
 * @returns {{c: any, hostState: any}}
 */
function guideRig(playOverrides = {}, ingameOverrides = {}, overlayOverrides = {}) {
  const play = {
    status: 'done',
    holdField: () => null,
    crossState: () => ({ pending: 0 }),
    ...playOverrides,
  };
  const hostState = {
    ingame: { entryGuideToken: {}, ...ingameOverrides },
    overlays: {
      popup: null,
      popupPending: null,
      popupOpt: null,
      backlog: { screen: null },
      ...overlayOverrides,
    },
  };
  return { c: { mode: 'play', play }, hostState };
}

test('ingame guide readiness gates pending holds and crosses and recovers when settled', () => {
  const settled = guideRig();
  assert.equal(rop6IngameEntryGuideReady(settled.c, settled.hostState), true, 'a settled idle HUD is eligible');
  const bare = guideRig();
  delete bare.c.play.holdField;
  delete bare.c.play.crossState;
  assert.equal(rop6IngameEntryGuideReady(bare.c, bare.hostState), true, 'missing readers stay eligible');
  const artHold = guideRig({ holdField: () => ({ map: 10, art: true, frames: 29 }) });
  assert.equal(rop6IngameEntryGuideReady(artHold.c, artHold.hostState), false, 'an art hold keeps the guide closed');
  const recordHold = guideRig({ holdField: () => ({ map: 10, frames: 3 }) });
  assert.equal(rop6IngameEntryGuideReady(recordHold.c, recordHold.hostState), false, 'a record hold keeps the guide closed');
  const pendingOne = guideRig({ crossState: () => ({ pending: 1 }) });
  assert.equal(rop6IngameEntryGuideReady(pendingOne.c, pendingOne.hostState), false, 'a pending cross keeps the guide closed');
  const pendingMore = guideRig({ crossState: () => ({ pending: 2 }) });
  assert.equal(rop6IngameEntryGuideReady(pendingMore.c, pendingMore.hostState), false, 'any positive pending keeps the guide closed');
  const crossing = guideRig({ status: 'cross' });
  assert.equal(rop6IngameEntryGuideReady(crossing.c, crossing.hostState), false, 'a cross status keeps the guide closed');
  const menuMode = guideRig({}, { menuMode: { driver: 'MissionMenu' } });
  assert.equal(rop6IngameEntryGuideReady(menuMode.c, menuMode.hostState), false, 'an open menu mode keeps the guide closed');
  const popup = guideRig({}, {}, { popup: {} });
  assert.equal(rop6IngameEntryGuideReady(popup.c, popup.hostState), false, 'a popup keeps the guide closed');
  const backlog = guideRig({}, {}, { backlog: { screen: {} } });
  assert.equal(rop6IngameEntryGuideReady(backlog.c, backlog.hostState), false, 'a backlog keeps the guide closed');
  const notPlay = guideRig();
  notPlay.c.mode = 'title';
  assert.equal(rop6IngameEntryGuideReady(notPlay.c, notPlay.hostState), false, 'a non play mode keeps the guide closed');
  const holdThrows = guideRig({ holdField: () => { throw new Error('hold unavailable'); } });
  assert.equal(rop6IngameEntryGuideReady(holdThrows.c, holdThrows.hostState), false, 'a throwing hold read keeps the guide closed');
  const crossThrows = guideRig({ crossState: () => { throw new Error('cross unavailable'); } });
  assert.equal(rop6IngameEntryGuideReady(crossThrows.c, crossThrows.hostState), false, 'a throwing cross read keeps the guide closed');
  const statusThrows = guideRig();
  Object.defineProperty(statusThrows.c.play, 'status', {
    get() { throw new Error('status unavailable'); },
  });
  assert.equal(rop6IngameEntryGuideReady(statusThrows.c, statusThrows.hostState), false, 'a throwing status read keeps the guide closed');
  const rig = guideRig({
    holdField: () => ({ map: 10, art: true, frames: 29 }),
    crossState: () => ({ pending: 1 }),
  });
  const owner = rig.hostState.ingame.entryGuideToken;
  assert.equal(rop6IngameEntryGuideReady(rig.c, rig.hostState), false, 'a refused attempt stays closed');
  assert.equal(rig.hostState.ingame.entryGuideToken, owner, 'a refused attempt keeps the same owner');
  rig.c.play.holdField = () => null;
  rig.c.play.crossState = () => ({ pending: 0 });
  assert.equal(rop6IngameEntryGuideReady(rig.c, rig.hostState), true, 'the same owner is eligible after the field settles');
  assert.equal(rig.hostState.ingame.entryGuideToken, owner, 'settling keeps the same owner');
  const hudPaint = sourceSlice('const rop6PpHudPaint = () => {', 'const rop6CtTimerFrame', 0, INGAME_SRC);
  const readyAt = hudPaint.indexOf('rop6IngameEntryGuideReady(c, rop6HostState)');
  const openAt = hudPaint.indexOf('openRop6EntryModal(');
  assert.ok(readyAt >= 0 && openAt > readyAt, 'the HUD paint opens the guide only through the readiness gate');
  const busy = sourceSlice('export function rop6PlayFieldTransitionBusy', 'export function rop6IngameEntryGuideReady', 0, INGAME_SRC);
  assert.match(busy, /holdField\?\.\(\)/u);
  assert.match(busy, /crossState\?\.\(\)\?\.pending/u);
  assert.match(busy, /status === 'cross'/u);
  assert.doesNotMatch(busy, /dataset/u, 'readiness reads runtime state only');
  assert.doesNotMatch(busy, /\bblock\b/u, 'readiness never keys on a block id');
  const guideReady = sourceSlice('export function rop6IngameEntryGuideReady', 'function installPaintBasics(c) {', 0, INGAME_SRC);
  assert.match(guideReady, /rop6PlayFieldTransitionBusy\(c\.play\)/u, 'guide readiness shares the transition predicate');
});

test('pause guide kind maps collection and mission and the costume tab only', () => {
  assert.equal(rop6PauseModeGuideKind({ driver: 'CollectionMenu' }), 'collection');
  assert.equal(rop6PauseModeGuideKind({ driver: 'MissionMenu' }), 'mission');
  assert.equal(rop6PauseModeGuideKind({ driver: 'CharacterMenu', screen: { mode: 1 } }), 'costume');
  assert.equal(rop6PauseModeGuideKind({ driver: 'CharacterMenu', screen: { mode: 0 } }), null);
  assert.equal(rop6PauseModeGuideKind({ driver: 'CharacterMenu' }), null);
  assert.equal(rop6PauseModeGuideKind({ driver: 'SummaryMenu' }), null);
  assert.equal(rop6PauseModeGuideKind({ driver: 'OptionMenu' }), null);
  assert.equal(rop6PauseModeGuideKind(null), null);
  assert.equal(rop6PauseModeGuideKind(undefined), null);
  assert.equal(rop6PauseModeGuideKind({}), null);
});

/**
 * Build a production ingame host rig for field idle ticks.
 * @param {any} [playOverrides]
 * @returns {{c: any, play: any, hostState: any, canvas: any}}
 */
function fieldIdleRig(playOverrides = {}) {
  const play = {
    status: 'running',
    waits: () => [],
    fieldState: () => ({ loaded: true }),
    holdField: () => null,
    crossState: () => ({ pending: 0 }),
    ...playOverrides,
  };
  const hostState = { ingame: { fieldIdle: 0, entryGuideToken: {} } };
  const canvas = { dataset: { rop6FieldIdle: '30' }, width: 1280, height: 768 };
  const c = createRop6IngameMenusHost({ hostState, rop6HostState: hostState, canvas, play, mode: 'play' });
  return { c, play, hostState, canvas };
}

test('play field transition busy covers holds and pending and cross and throwing reads', () => {
  const settled = { status: 'running', holdField: () => null, crossState: () => ({ pending: 0 }) };
  assert.equal(rop6PlayFieldTransitionBusy(settled), false, 'a settled runtime is not busy');
  assert.equal(rop6PlayFieldTransitionBusy(null), true, 'a missing play fails closed');
  assert.equal(rop6PlayFieldTransitionBusy({ ...settled, holdField: () => ({ map: 10, frames: 1 }) }), true, 'a record hold is busy');
  assert.equal(rop6PlayFieldTransitionBusy({ ...settled, holdField: () => ({ map: 10, art: true, frames: 1 }) }), true, 'an art hold is busy');
  assert.equal(rop6PlayFieldTransitionBusy({ ...settled, crossState: () => ({ pending: 1 }) }), true, 'a pending cross is busy');
  assert.equal(rop6PlayFieldTransitionBusy({ ...settled, status: 'cross' }), true, 'a cross status is busy');
  assert.equal(rop6PlayFieldTransitionBusy({ ...settled, holdField: () => { throw new Error('hold unavailable'); } }), true, 'a throwing hold read is busy');
  assert.equal(rop6PlayFieldTransitionBusy({ ...settled, crossState: () => { throw new Error('cross unavailable'); } }), true, 'a throwing cross read is busy');
  const statusThrows = { ...settled };
  Object.defineProperty(statusThrows, 'status', { get() { throw new Error('status unavailable'); } });
  assert.equal(rop6PlayFieldTransitionBusy(statusThrows), true, 'a throwing status read is busy');
});

test('play field transition busy prefers the direct ingame arm read', () => {
  let crossCalls = 0;
  const crossState = () => { crossCalls += 1; return { pending: 3 }; };
  const base = { status: 'running', holdField: () => null, crossState };
  assert.equal(rop6PlayFieldTransitionBusy({ ...base, ingameArm: () => 0 }), false, 'a direct zero arm settles');
  assert.equal(crossCalls, 0, 'a direct zero arm never builds the cross state');
  assert.equal(rop6PlayFieldTransitionBusy({ ...base, ingameArm: () => 1 }), true, 'a direct positive arm is busy');
  assert.equal(crossCalls, 0, 'a direct positive arm never builds the cross state');
  assert.equal(rop6PlayFieldTransitionBusy({ ...base, ingameArm: () => undefined }), true, 'an undefined direct arm falls back to pending');
  assert.equal(crossCalls, 1, 'an undefined direct arm reads the fallback once');
  const busy = sourceSlice('export function rop6PlayFieldTransitionBusy', 'export function rop6IngameEntryGuideReady', 0, INGAME_SRC);
  assert.match(busy, /\(play\.ingameArm\?\.\(\) \?\? play\.crossState\?\.\(\)\?\.pending \?\? 0\) > 0/u, 'the direct arm read wins in the predicate');
});

test('field idle stays at zero during transitions and counts only settled ticks', () => {
  const rig = fieldIdleRig();
  const tickN = (n) => { for (let i = 0; i < n; i += 1) rig.c.rop6PpFieldIdleTick(); };
  rig.play.holdField = () => ({ map: 10, frames: 2 });
  rig.hostState.ingame.fieldIdle = 45;
  tickN(35);
  assert.equal(rig.hostState.ingame.fieldIdle, 0, 'a record hold over thirty ticks never accrues idle');
  assert.equal(rig.canvas.dataset.rop6FieldIdle, '', 'stale published idle clears at zero');
  rig.play.holdField = () => ({ map: 10, art: true, frames: 93 });
  rig.hostState.ingame.fieldIdle = 44;
  rig.canvas.dataset.rop6FieldIdle = '30';
  tickN(35);
  assert.equal(rig.hostState.ingame.fieldIdle, 0, 'an art hold over thirty ticks never accrues idle');
  assert.equal(rig.canvas.dataset.rop6FieldIdle, '', 'stale published idle clears during an art hold');
  rig.play.holdField = () => null;
  rig.play.crossState = () => ({ pending: 1 });
  rig.hostState.ingame.fieldIdle = 12;
  rig.canvas.dataset.rop6FieldIdle = '30';
  tickN(35);
  assert.equal(rig.hostState.ingame.fieldIdle, 0, 'a pending cross over thirty ticks never accrues idle');
  rig.play.crossState = () => ({ pending: 0 });
  rig.play.status = 'cross';
  rig.hostState.ingame.fieldIdle = 7;
  rig.c.rop6PpFieldIdleTick();
  assert.equal(rig.hostState.ingame.fieldIdle, 0, 'a cross status resets idle');
  rig.play.status = 'running';
  rig.play.holdField = () => { throw new Error('hold unavailable'); };
  rig.hostState.ingame.fieldIdle = 7;
  rig.c.rop6PpFieldIdleTick();
  assert.equal(rig.hostState.ingame.fieldIdle, 0, 'a throwing hold read resets idle');
  rig.play.holdField = () => null;
  rig.hostState.ingame.fieldIdle = 0;
  rig.canvas.dataset.rop6FieldIdle = '';
  rig.c.rop6PpFieldIdleTick();
  assert.equal(rig.hostState.ingame.fieldIdle, 1, 'the first eligible settled tick counts as one');
  assert.equal(rig.canvas.dataset.rop6FieldIdle, '', 'publication waits for thirty ticks');
  tickN(28);
  assert.equal(rig.hostState.ingame.fieldIdle, 29, 'twenty nine settled ticks stay below the gate');
  assert.equal(rig.canvas.dataset.rop6FieldIdle, '', 'twenty nine settled ticks stay unpublished');
  rig.c.rop6PpFieldIdleTick();
  assert.equal(rig.hostState.ingame.fieldIdle, 30, 'thirty settled ticks reach the gate');
  assert.equal(rig.canvas.dataset.rop6FieldIdle, '30', 'thirty settled ticks publish thirty');
  rig.c.rop6PpFieldIdleTick();
  assert.equal(rig.hostState.ingame.fieldIdle, 31, 'idle keeps counting after publication');
  assert.equal(rig.canvas.dataset.rop6FieldIdle, '30', 'publication stays at the thirty tick mark');
  rig.play.holdField = () => ({ map: 10, frames: 1 });
  rig.c.rop6PpFieldIdleTick();
  assert.equal(rig.hostState.ingame.fieldIdle, 0, 'an interruption resets the count');
  assert.equal(rig.canvas.dataset.rop6FieldIdle, '', 'an interruption clears published idle');
  rig.play.holdField = () => null;
  rig.c.rop6PpFieldIdleTick();
  assert.equal(rig.hostState.ingame.fieldIdle, 1, 'counting restarts at one after an interruption');
  const idleTick = sourceSlice('const rop6PpFieldIdleTick = () => {', 'Object.assign(c, { rop6PpInvenPaint, rop6PpFieldIdleTick });', 0, INGAME_SRC);
  assert.match(idleTick, /rop6PlayFieldTransitionBusy\(c\.play\)/u, 'field idle shares the transition predicate');
});

test('play entry note resets field idle with the guide token', () => {
  const source = sourceSlice('function rop6NotePlayEntryFx(c) {', 'function rop6PublishLegacyRunning(c, block) {', 0, PLAY_SESSION_SRC);
  const ctx = vmHelper(source, {}, 'rop6NotePlayEntryFx');
  const staleToken = {};
  const play = { id: 'play-entry' };
  const warmCalls = [];
  const c = {
    tkRun: 7,
    play,
    assetsHost: {
      warmIngameGuide: (arg) => { warmCalls.push(arg); },
    },
    hostState: { ingame: { entryGuideToken: staleToken, fieldIdle: 45 } },
    vpfOpenedAt: { hud: null },
  };
  ctx.rop6NotePlayEntryFx(c);
  assert.equal(c.hostState.ingame.fieldIdle, 0, 'play entry resets idle');
  assert.notEqual(c.hostState.ingame.entryGuideToken, staleToken, 'play entry mints a fresh guide token');
  assert.equal(c.vpfOpenedAt.hud, 7, 'play entry still opens the HUD age clock');
  assert.equal(warmCalls.length, 1, 'play entry warms the ingame guide once');
  assert.equal(warmCalls[0], play, 'play entry warms the guide for the live play');
});
