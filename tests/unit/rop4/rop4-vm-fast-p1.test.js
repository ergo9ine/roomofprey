// Consolidated unit suite (15 source files): tests/unit/rop4/rop4-vm-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd } from '../../../src/game/profile.js';
import { getSwitchEvent } from '../../../src/game/state.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { reachableTransitions, resolveEvtIdx } from '../../../src/packs/rop4/core/events.js';
import { findOp80Targets } from '../../../src/packs/rop4/core/map-file.js';
import { CONDITION_WIDTHS_ROP4, FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../../../src/packs/rop4/core/opcode.js';
import { loadRoP4Cash, loadRoP4CashHave, ROP4_CASH_FORMAT, rop4CashKey, saveRoP4Cash } from '../../../src/packs/rop4/core/save.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { getSwitchSelect4, ROP4_ENDING_LAYOUT } from '../../../src/packs/rop4/core/state.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { ACHIEVEMENT_BAR_BASE_OFFSET_X, ACHIEVEMENT_BAR_BASE_OFFSET_Y, ACHIEVEMENT_BAR_FILL_ASSET, ACHIEVEMENT_BAR_HEIGHT, ACHIEVEMENT_BAR_MAX_BUDGET, ACHIEVEMENT_BAR_TAIL_ASSET, buildAchievementBarSegments, calculateAchievementBudget, renderAchievementBar, renderAchievementBarForFrame, resolveAchievementFrameState } from '../../../src/packs/rop4/legacy-v1/render/achievement.js';
import { characterMenuGateOpen4, characterMenuHitAt, CHARMENU_CLOSE_DISPATCH_ROP4, CHARMENU_COLLECT_OPEN_DISPATCH_ROP4, CHARMENU_CURSOR_DISPATCH_ROP4, CHARMENU_FAIL_CLOSED_ROP4, CHARMENU_ICONTALK_DISPATCH_ROP4, CHARMENU_INERT_DISPATCH_ROP4, CHARMENU_INVENTORY_COMP_ROP4, CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4, CHARMENU_LOCK_POPUP_DISPATCH_ROP4, CHARMENU_MAP_OPEN_DISPATCH_ROP4, CHARMENU_MISS_DISPATCH_ROP4, CHARMENU_OPEN_DISPATCH_ROP4, CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, CHARMENU_SYSTEM_MENU_ROP4, CHARMENU_TIMELINE_COMP_ROP4, CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, createCharacterMenu4, describeCharacterMenuDraw, layoutCharacterMenu4, ROP4_CHARMENU_LOGICAL, selectCharacterMenuAt } from '../../../src/packs/rop4/legacy-v1/render/charactermenu.js';
import { buildRoP4CollectDetail, paintRoP4CollectDetail, ROP4_COLLECTDETAIL_ART_ENDINGS, ROP4_COLLECTDETAIL_COLORS, ROP4_COLLECTDETAIL_FRAME, ROP4_COLLECTDETAIL_IMAGE_BASE, roP4CollectDetailLockedCopy, roP4CollectDetailNumberText } from '../../../src/packs/rop4/legacy-v1/render/collectdetail.js';
import { buildRoP4CollectionModel, getRoP4EndSwitch, ROP4_ENDING_BANK_BYTES, ROP4_ENDING_TOTAL, ROP4_GALLERY_TABS, ROP4_TAB_SOURCE, setRoP4EndSwitch, tabForCat } from '../../../src/packs/rop4/legacy-v1/render/collection.js';
import { createRoP4CollectDetailController } from '../../../src/packs/rop4/legacy-v1/ui/collectdetail.js';
import { createRoP4GalleryController } from '../../../src/packs/rop4/legacy-v1/ui/gallery.js';
import { CONTROLS_ROP4, SCREEN_ROP4, SELECT_MENU_ROP4, SUBMENU_COMP_ROP4, touchInRegion4 } from '../../../src/packs/rop4/render/controls.js';
import { layoutRoP4Dialogue, layoutRoP4Select, measureRoP4Run, ROP4_DIALOGUE_HAN_ADVANCE, ROP4_DIALOGUE_HOST_NOTES, ROP4_DIALOGUE_OTHER_ADVANCE, ROP4_DIALOGUE_PALETTE, ROP4_DIALOGUE_SPACE_ADVANCE, ROP4_DIALOGUE_UNKNOWN, ROP4_SELECT_BARS, ROP4_SELECT_QUESTION_OPS } from '../../../src/packs/rop4/render/dialogue.js';
import { decodeTextBank } from '../../../src/packs/rop4/render/font.js';
import { expandStagedChild } from '../../../src/packs/rop4/render/images.js';
import { countRop4PaintedPixels } from '../../../src/packs/rop4/render/layout-helpers.js';
import { parseRoP4Markup } from '../../../src/packs/rop4/render/markup.js';
import { ROP4_BGM_ASSET_BASE, ROP4_BGM_ID_MAX, ROP4_BGM_RESTORE_ID, ROP4_SFX_ASSET_BASE, ROP4_SFX_ID_MAX } from '../../../src/packs/rop4/resources/audio.js';
import { createRoP4AudioHost, createRoP4AudioPlayer, isRoP4AutoplayBlock, resolveRoP4BgmId, resolveRoP4SfxId, ROP4_AUDIO_BGM_BASE, ROP4_AUDIO_BGM_MAX, ROP4_AUDIO_BGM_RESTORE, ROP4_AUDIO_SFX_BASE, ROP4_AUDIO_SFX_MAX, ROP4_OPTION_BGM_FS_OFFSET, ROP4_OPTION_BGM_REC_OFFSET, ROP4_OPTION_SFX_FS_OFFSET, ROP4_OPTION_SFX_REC_OFFSET, ROP4_OPTION_SOUND_DEFAULT } from '../../../src/packs/rop4/ui/audio-host.js';
import { createCollectServices } from '../../../src/packs/rop4/ui/collection-facade.js';
import { createRoP4Device } from '../../../src/packs/rop4/ui/device-facade.js';
import { resourceHash } from '../../../src/resources/vfs.js';
import { buildDoc } from '../../fixtures/rop4-endings/extract-endings.mjs';
import { replayEnding } from '../../fixtures/rop4-routes/_replay.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-achievement-paint.test.js ---
await __suiteDescribe("rop4-achievement-paint", async () => {
/** RoP4 achievement bar renderer tests — arithmetic proof, segmented tiling, staged fidelity.
 *
 *  Tests:
 *  - Pinned sha256 + dimensions of staged df2186_0 (fill) and df2187_0 (tail cap).
 *  - Native integer arithmetic proof: 0 -> 0 px, 50 -> 108 px, 100 -> 216 px.
 *  - Full 0..100 percentage table (101/101 values checked) + 0..24 mission table.
 *  - Segmented 1-px tiling: anchor (compX + 0xa, compY + 0x1f), fill df2186 up to budget - 2,
 *    tail cap df2187 at budget - 1.
 *  - Disciplined pixel counts: blank canvas scores 0, painted canvas scores budget * 12.
 *  - Frame resolution: Keyword and ColEnd paint, Mission fails closed by name.
 */



const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');

/* ---------------- 1. staged asset fidelity ---------------- */

test('rop4 achievement: df2186_0 and df2187_0 staged byte-exact with pinned sha256 and dimensions', () => {
  const p2186 = path.join(IMG, 'df2186_0.json');
  const p2187 = path.join(IMG, 'df2187_0.json');

  assert.ok(fs.existsSync(p2186), 'df2186_0.json exists on disk');
  assert.ok(fs.existsSync(p2187), 'df2187_0.json exists on disk');

  const doc2186 = JSON.parse(fs.readFileSync(p2186, 'utf8'));
  const doc2187 = JSON.parse(fs.readFileSync(p2187, 'utf8'));

  // df2186_0: fill strip, 32 B raw, 1x12, 4bpp, 6 palette entries
  assert.equal(doc2186.record.size, 32, 'df2186_0 size 32 B');
  assert.equal(
    doc2186.record.sha256,
    'fabc9c01e9107c989e87b62a9843e567517db944437d0fbfd88b47ad1a45bd26',
    'df2186_0 sha256 pinned',
  );
  assert.equal(doc2186.childCount, 1, 'df2186_0 childCount 1');
  assert.equal(doc2186.children[0].w, 1, 'df2186_0 width 1');
  assert.equal(doc2186.children[0].h, 12, 'df2186_0 height 12');
  assert.equal(doc2186.children[0].bpp, 4, 'df2186_0 bpp 4');
  assert.equal(doc2186.children[0].paletteCount, 6, 'df2186_0 paletteCount 6');

  // df2187_0: tail cap, 44 B raw, 1x12, 4bpp, 12 palette entries
  assert.equal(doc2187.record.size, 44, 'df2187_0 size 44 B');
  assert.equal(
    doc2187.record.sha256,
    '94e7082c08f580c136bc460566549a824661ac522ca080709744c9154e224cd3',
    'df2187_0 sha256 pinned',
  );
  assert.equal(doc2187.childCount, 1, 'df2187_0 childCount 1');
  assert.equal(doc2187.children[0].w, 1, 'df2187_0 width 1');
  assert.equal(doc2187.children[0].h, 12, 'df2187_0 height 12');
  assert.equal(doc2187.children[0].bpp, 4, 'df2187_0 bpp 4');
  assert.equal(doc2187.children[0].paletteCount, 12, 'df2187_0 paletteCount 12');
});

/* ---------------- 2. native integer arithmetic proof table ---------------- */

test('rop4 achievement: scalar -> px table proof (0, 50, 100 + full 0..100 table checked)', () => {
  // Key proof points
  assert.equal(calculateAchievementBudget(0), 0, 'scalar 0% -> 0 px');
  assert.equal(calculateAchievementBudget(50), 108, 'scalar 50% -> 108 px');
  assert.equal(calculateAchievementBudget(100), 216, 'scalar 100% -> 216 px');

  // Full 0..100 percentage proof table
  let checked = 0;
  for (let p = 0; p <= 100; p += 1) {
    const budget = calculateAchievementBudget(p);
    const expected = Math.floor((p * 216) / 100);
    assert.equal(budget, expected, `percentage ${p}% -> ${expected} px`);
    assert.ok(budget >= 0 && budget <= 216, `budget ${budget} in 0..216`);
    checked += 1;
  }
  assert.equal(checked, 101, 'all 101 percentage values 0..100 verified');

  // Full 0..24 mission proof table
  let missionChecked = 0;
  for (let s = 0; s <= 24; s += 1) {
    const budget = calculateAchievementBudget(s, 24);
    const p = Math.floor((s * 100) / 24);
    const expected = Math.floor((p * 216) / 100);
    assert.equal(budget, expected, `mission count ${s}/24 (p=${p}%) -> ${expected} px`);
    missionChecked += 1;
  }
  assert.equal(missionChecked, 25, 'all 25 mission scalar values 0..24 verified');

  // Boundaries and edge cases
  assert.throws(() => calculateAchievementBudget(-1), /RangeError/);
  assert.throws(() => calculateAchievementBudget(101), /RangeError/);
  assert.throws(() => calculateAchievementBudget(1.5), /TypeError/);
  assert.throws(() => calculateAchievementBudget(25, 24), /RangeError/);
});

/* ---------------- 3. segmented 1-px column tiling ---------------- */

test('rop4 achievement: segmented 1-px column tiling at anchor (compX + 0xa, compY + 0x1f)', () => {
  const anchorX = 100;
  const anchorY = 50;

  // Empty bar: budget = 0 -> 0 segments
  const empty = buildAchievementBarSegments({ scalar: 0, anchorX, anchorY });
  assert.equal(empty.budget, 0, 'empty budget 0');
  assert.equal(empty.width, 0, 'empty width 0');
  assert.equal(empty.segments.length, 0, 'empty segments 0');

  // Single pixel: budget = 1 -> 1 tail cap segment, 0 fill
  const single = buildAchievementBarSegments({ scalar: 1, anchorX, anchorY });
  assert.equal(single.budget, 2, 'p=1% -> 2 px'); // floor(1 * 216 / 100) = 2

  // Half bar: 50% -> 108 px (107 fill + 1 tail cap)
  const half = buildAchievementBarSegments({ scalar: 50, anchorX, anchorY });
  assert.equal(half.budget, 108, 'budget 108');
  assert.equal(half.startX, anchorX + ACHIEVEMENT_BAR_BASE_OFFSET_X, 'startX = anchorX + 10');
  assert.equal(half.startY, anchorY + ACHIEVEMENT_BAR_BASE_OFFSET_Y, 'startY = anchorY + 31');
  assert.equal(half.segments.length, 108, '108 segments total');
  assert.equal(half.fillCount, 107, '107 fill segments');
  assert.equal(half.tailCount, 1, '1 tail segment');

  // Verify tiling sequence: fill df2186 on 0..106, tail df2187 at 107
  for (let i = 0; i < 107; i += 1) {
    const seg = half.segments[i];
    assert.equal(seg.x, anchorX + 10 + i, `segment ${i} x position`);
    assert.equal(seg.y, anchorY + 31, `segment ${i} y position`);
    assert.equal(seg.asset, ACHIEVEMENT_BAR_FILL_ASSET, `segment ${i} is fill df2186_0`);
    assert.equal(seg.isTail, false, `segment ${i} is not tail`);
  }
  const tailSeg = half.segments[107];
  assert.equal(tailSeg.x, anchorX + 10 + 107, 'tail segment x position');
  assert.equal(tailSeg.y, anchorY + 31, 'tail segment y position');
  assert.equal(tailSeg.asset, ACHIEVEMENT_BAR_TAIL_ASSET, 'tail segment is tail cap df2187_0');
  assert.equal(tailSeg.isTail, true, 'tail segment isTail true');

  // Full bar: 100% -> 216 px (215 fill + 1 tail cap)
  const full = buildAchievementBarSegments({ scalar: 100, anchorX, anchorY });
  assert.equal(full.budget, 216, 'budget 216');
  assert.equal(full.fillCount, 215, '215 fill segments');
  assert.equal(full.tailCount, 1, '1 tail segment');
  assert.equal(full.segments[215].isTail, true, 'last segment 215 is tail');
  assert.equal(full.segments[214].isTail, false, 'segment 214 is fill');
});

/* ---------------- 4. canvas compositing and disciplined pixel scoring ---------------- */

test('rop4 achievement: canvas compositing — blank canvas scores 0, painted scores budget * 12', () => {
  const d2186 = JSON.parse(fs.readFileSync(path.join(IMG, 'df2186_0.json'), 'utf8'));
  const d2187 = JSON.parse(fs.readFileSync(path.join(IMG, 'df2187_0.json'), 'utf8'));
  const fillRgba = expandStagedChild(d2186.children[0]);
  const tailRgba = expandStagedChild(d2187.children[0]);

  // Both strips have exactly 12/12 disciplined pixels
  assert.equal(countRop4PaintedPixels(fillRgba, 12), 12, 'fill df2186_0 paints 12/12 disciplined pixels');
  assert.equal(countRop4PaintedPixels(tailRgba, 12), 12, 'tail df2187_0 paints 12/12 disciplined pixels');

  // Screen buffer 400x240
  const W = 400;
  const H = 240;
  const target = {
    width: W,
    height: H,
    data: new Uint8ClampedArray(W * H * 4),
  };

  // Blank canvas control scores 0
  assert.equal(countRop4PaintedPixels(target.data, W * H), 0, 'blank canvas scores 0');

  // Render 50% achievement bar (budget = 108 px)
  const receipt = renderAchievementBar({
    scalar: 50,
    anchorX: 20,
    anchorY: 30,
    target,
    fillRgba,
    tailRgba,
  });

  assert.equal(receipt.budget, 108, 'receipt budget 108');
  assert.equal(receipt.segmentsPainted, 108, '108 segments painted');
  assert.equal(receipt.placedAt.x, 30, 'placedAt.x = 20 + 10 = 30');
  assert.equal(receipt.placedAt.y, 61, 'placedAt.y = 30 + 31 = 61');

  // Disciplined pixel count on target buffer: 108 columns * 12 pixels = 1296 pixels
  const counted = countRop4PaintedPixels(target.data, W * H);
  assert.equal(counted, 108 * 12, 'target buffer scores exactly 108 * 12 = 1296 disciplined pixels');
  assert.equal(receipt.paintedPixels, 108 * 12, 'receipt paintedPixels matches buffer recount');

  // Test with 2D context mock (putImageData)
  const calls = [];
  const mockCtx = {
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img, x, y) => { calls.push({ x, y, img }); },
  };

  renderAchievementBar({
    scalar: 50,
    anchorX: 20,
    anchorY: 30,
    ctx: mockCtx,
    fillRgba,
    tailRgba,
  });

  assert.equal(calls.length, 108, 'putImageData called 108 times (1 per segment column)');
  assert.equal(calls[0].x, 30, 'first call x = 30');
  assert.equal(calls[107].x, 30 + 107, 'last call x = 137');
});

/* ---------------- 5. frame state resolution & fail-closed ---------------- */

test('rop4 achievement: frame resolution — Keyword & ColEnd paint; Mission fails closed by name', () => {
  // Keyword: known / 200
  const kwState = { summary: { known: 100, total: 200 } };
  const kw = resolveAchievementFrameState('keyword', kwState);
  assert.equal(kw.frame, 'keyword');
  assert.equal(kw.scalar, 100);
  assert.equal(kw.total, 200);
  const kwBudget = calculateAchievementBudget(kw.scalar, kw.total);
  assert.equal(kwBudget, 108, 'Keyword 100/200 -> 108 px');

  // ColEnd: unlocked / 40
  const ceState = { summary: { unlocked: 20, total: 40 } };
  const ce = resolveAchievementFrameState('colend', ceState);
  assert.equal(ce.frame, 'colend');
  assert.equal(ce.scalar, 20);
  assert.equal(ce.total, 40);
  const ceBudget = calculateAchievementBudget(ce.scalar, ce.total);
  assert.equal(ceBudget, 108, 'ColEnd 20/40 -> 108 px');

  // Also accepts 'collection' alias
  const coll = resolveAchievementFrameState('collection', { summary: { unlocked: 40, total: 40 } });
  assert.equal(coll.scalar, 40);
  assert.equal(calculateAchievementBudget(coll.scalar, coll.total), 216, 'Collection 40/40 -> 216 px');

  // Mission: state cell +0x92 is unmodelled in port -> MUST FAIL CLOSED BY NAME
  assert.throws(
    () => resolveAchievementFrameState('mission', { cell92: 12 }),
    /Mission frame state source .* is unmodelled in the port \(fail closed\)/,
    'Mission frame fails closed by name',
  );
  assert.throws(
    () => renderAchievementBarForFrame('mission', {}),
    /Mission frame state source .* is unmodelled/,
    'renderAchievementBarForFrame fails closed for Mission',
  );

  // Unknown frame fails closed
  assert.throws(() => resolveAchievementFrameState('unknown_frame', {}), /unrecognised frame/);
});
});

// --- tests/rop4-audio-host.test.js ---
await __suiteDescribe("rop4-audio-host", async () => {
/** GAME-PACK 4 (RoP4) audio-host proofs (node only — no browser, no images).
 *
 * Proves the host that turns the VM's recorded effects into staged-track
 * playback: op108 100-restore replays the previous BGM (never track 100),
 * any negative stops, BGM/SFX resolve through their own disjoint bases, and
 * unstaged/out-of-range ids fail closed (skip descriptors, never throws into
 * the game loop). The native bases are cross-checked read-only against the
 * sibling-owned `src/packs/rop4/resources/audio.js` so a drift fails loudly.
 */


/** Staged-track stand-in: bgm 6 -> df1602_0, sfx 32 -> df1650_0. */
function fakeTracks() {
  return [
    { assetId: 1602, record: 'df1602_0', kind: 'bgm', index: 6, vfs: { hash: 'e757cc27' } },
    { assetId: 1613, record: 'df1613_0', kind: 'bgm', index: 17, vfs: { hash: 'e7585cc9' } },
    { assetId: 1600, record: 'df1600_0', kind: 'bgm', index: 4, vfs: { hash: 'fake04' } },
    { assetId: 1650, record: 'df1650_0', kind: 'sfx', index: 32, vfs: { hash: 'fake32' } },
  ];
}

const fakeSrcFor = (track) => `/assets4/audio/${track.vfs.hash}.ogg`;

function fakeAudioElement() {
  return {
    src: '',
    currentTime: 0,
    paused: true,
    volume: 1,
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; delete this[k]; },
    remove() { this.removed = true; },
    pause() { this.paused = true; },
    load() {},
    play() { this.paused = false; return Promise.resolve(); },
  };
}

test('rop4 audio host: native bases match the sibling decoder (read-only)', () => {
  assert.equal(ROP4_AUDIO_BGM_BASE, ROP4_BGM_ASSET_BASE);
  assert.equal(ROP4_AUDIO_BGM_MAX, ROP4_BGM_ID_MAX);
  assert.equal(ROP4_AUDIO_SFX_BASE, ROP4_SFX_ASSET_BASE);
  assert.equal(ROP4_AUDIO_SFX_MAX, ROP4_SFX_ID_MAX);
  assert.equal(ROP4_AUDIO_BGM_RESTORE, ROP4_BGM_RESTORE_ID);
  assert.equal(ROP4_AUDIO_BGM_BASE, 0x63c);
  assert.equal(ROP4_AUDIO_SFX_BASE, 0x652);
});

test('rop4 audio host: op108 arms — 100 restores, negative stops, else id+0x63c', () => {
  assert.deepEqual(resolveRoP4BgmId(100), { mode: 'restore', assetId: null, reason: null });
  assert.deepEqual(resolveRoP4BgmId(-1), { mode: 'stop', assetId: null, reason: null });
  assert.deepEqual(resolveRoP4BgmId(-128), { mode: 'stop', assetId: null, reason: null });
  assert.deepEqual(resolveRoP4BgmId(0), { mode: 'play', assetId: 1596, reason: null });
  assert.deepEqual(resolveRoP4BgmId(6), { mode: 'play', assetId: 1602, reason: null });
  assert.deepEqual(resolveRoP4BgmId(21), { mode: 'play', assetId: 1617, reason: null });
  assert.equal(resolveRoP4BgmId(22).mode, 'skip');
  assert.equal(resolveRoP4BgmId(127).mode, 'skip');
});

test('rop4 audio host: op109 resolves only inside the SFX namespace', () => {
  assert.deepEqual(resolveRoP4SfxId(1618), { assetId: 1618, reason: null });
  assert.deepEqual(resolveRoP4SfxId(1650), { assetId: 1650, reason: null });
  assert.deepEqual(resolveRoP4SfxId(1682), { assetId: 1682, reason: null });
  // BGM assets are NOT valid SFX (namespace split, shared numerals aside).
  assert.equal(resolveRoP4SfxId(1596).assetId, null);
  assert.equal(resolveRoP4SfxId(1617).assetId, null);
  assert.equal(resolveRoP4SfxId(1683).assetId, null);
});

test('rop4 audio host: numerals resolve per-namespace, never bare', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const [bgm, sfx] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(bgm.action, 'play');
  assert.equal(bgm.assetId, 1602);
  assert.equal(bgm.record, 'df1602_0');
  assert.equal(bgm.src, '/assets4/audio/e757cc27.ogg');
  // Reversed loop policy: the BGM arm always passes loop = 1 to mdaPlay
  // (`mov r2,#1 @0xc9688` -> `@0xc94fc`); SFX passes 0 (`@0xc9644`).
  assert.equal(bgm.loop, true);
  assert.equal(sfx.action, 'play');
  assert.equal(sfx.byte, 32);
  assert.equal(sfx.assetId, 1650);
  assert.equal(sfx.record, 'df1650_0');
  assert.equal(sfx.loop, false);
});

test('rop4 audio host: 100 restores the scene default, not the last played track', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  // Scene default is 4 (mirrors the `Map::LoadSceneInfo @0xab47c` write);
  // the script plays 6. Restore must play 4, never 6 and never track 100.
  host.setSceneDefaultBgm(4);
  const [played] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(played.action, 'play');
  assert.equal(played.bgmId, 6);
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 4);
  assert.equal(restored.assetId, 1600);
  assert.equal(restored.via, 'restore');
  assert.equal(restored.loop, true);
});

test('rop4 audio host: 100 on a 0xFF scene default stops (native read-back as -1)', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.setSceneDefaultBgm(0xff);
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'stop');
  assert.equal(restored.via, 'restore-default-none');
});

test('rop4 audio host: restore with no scene entered is a silent no-op', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'none');
  assert.equal(restored.reason, 'restore-unknown-default');
});

test('rop4 audio host: a stop does not clear the restore target', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  // Native: the `@0x83570` strb writes the stop to `[EventMgr+#7]`, but the
  // restore source `[[#0x9c]+2]` is written only at `@0xab47c` on scene
  // load — so 100 after a stop still plays the scene default (4), which
  // the last-played guess (6) would have gotten wrong.
  host.setSceneDefaultBgm(4);
  host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  const [stop, soundStop] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
    { type: 'soundStop', mapId: 163, opcode: 39, operands: [], via: 'StopSound' },
  ]);
  assert.equal(stop.action, 'stop');
  assert.equal(soundStop.action, 'stop');
  assert.equal(soundStop.via, 'soundStop');
  assert.equal(host.currentBgm, null);
  assert.equal(host.sceneDefaultBgm, 4);
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 4);
  assert.equal(restored.via, 'restore');
});

test('rop4 audio host: scene-default feed validates u8 and bgm 17 loops like any BGM', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  assert.throws(() => host.setSceneDefaultBgm(256), /u8/);
  assert.throws(() => host.setSceneDefaultBgm(-1), /u8/);
  // df1613_0 is bgm 17: inside `IsBGSound` (17 <= 0x15 @0xc90e0), so it
  // plays and loops through the BGM arm with no exception.
  const [sting] = host.consumeEffects([
    { type: 'bgm', mapId: 475, opcode: 108, operands: [17], bgmId: 17, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(sting.action, 'play');
  assert.equal(sting.assetId, 1613);
  assert.equal(sting.record, 'df1613_0');
  assert.equal(sting.loop, true);
});

test('rop4 audio host: unstaged tracks fail closed, never throw', () => {
  const host = createRoP4AudioHost({ tracks: [], srcFor: fakeSrcFor });
  const [bgm, sfx] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(bgm.action, 'skip');
  assert.equal(bgm.reason, 'unstaged');
  assert.equal(sfx.action, 'skip');
  assert.equal(sfx.reason, 'unstaged');
});

test('rop4 audio host: scene-163 entry order (stop, play 6, sfx 32)', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const out = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.deepEqual(out.map((d) => d.action), ['stop', 'play', 'play']);
  assert.equal(host.currentBgm, 6);
});

test('rop4 audio player: BGM replace + SFX one-shot + autoplay retry', async () => {
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  assert.equal(player.snapshot().bgmKey, 'bgm:6');
  assert.equal(player.snapshot().liveBgm, true);
  // Reversed loop policy (mdaPlay r1 = 1 on the BGM arm @0xc94fc): the
  // element itself loops.
  assert.equal(made[0].loop, true);
  // Same-src replay restarts (native rebuilds the clip): a new element.
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  assert.equal(made.length, 2);
  assert.equal(made[0].removed, true);
  assert.equal(made[1].loop, true);
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(made[2].loop, false);
  assert.equal(player.snapshot().playedSfx, 1);
  assert.equal(player.snapshot().lastSfx.byte, 32);
  assert.equal(player.snapshot().liveSfx, true);
  assert.equal(player.playBgm({ kind: 'bgm', action: 'stop' }), 'stopped');
  assert.equal(player.snapshot().liveBgm, false);

  // Autoplay block settles flagged and retries from the gesture.
  const blockedEl = fakeAudioElement();
  const err = new Error('play() failed because the user didn\'t interact');
  err.name = 'NotAllowedError';
  blockedEl.play = () => Promise.reject(err);
  const player2 = createRoP4AudioPlayer({ createAudio: (src) => { blockedEl.src = src; return blockedEl; } });
  assert.equal(player2.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg' }), 'pending');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(player2.snapshot().blocked, true);
  blockedEl.play = function play() { this.paused = false; return Promise.resolve(); };
  assert.equal(player2.retryBlocked(), 'pending');
  assert.equal(isRoP4AutoplayBlock(err), true);
  assert.equal(isRoP4AutoplayBlock(new Error('decode failed')), false);
});

test('rop4 audio player: one effect voice — a new SFX cuts the previous, never overlaps', () => {
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  // Reversed overlap policy: the native effect arm stops the effect slot
  // (`SM_StopEffectSound @0xc9514`) before every effect play
  // (`SM_PlayEffSound @0xc9444`) — last-wins, never overlapping.
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 0, src: '/assets4/audio/fake00.ogg', loop: false }), 'pending');
  assert.equal(made.length, 2);
  assert.equal(made[0].removed, true, 'the previous one-shot is released before the new play');
  assert.equal(made[0].paused, true, 'the cut voice is paused, never left playing underneath');
  assert.equal(made[1].removed, undefined, 'the new voice owns the slot');
  assert.equal(made[1].loop, false, 'the SFX arm always passes loop = 0 (mov r2,#0 @0xc9644)');
  assert.equal(player.snapshot().playedSfx, 2);
  assert.equal(player.snapshot().lastSfx.byte, 0);
  assert.equal(player.snapshot().liveSfx, true);
});

test('rop4 audio player: SFX never touch the BGM element (no stop on the effect arm)', () => {
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  const bgmEl = made[0];
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 0, src: '/assets4/audio/fake00.ogg', loop: false }), 'pending');
  assert.equal(bgmEl.removed, undefined, 'effect plays never release the BGM element (no SM_StopBgmSound on the effect arm)');
  assert.equal(player.snapshot().bgmKey, 'bgm:6');
  assert.equal(player.snapshot().liveBgm, true);
  assert.equal(player.snapshot().liveSfx, true, 'both voices hold their own slot independently');
});

test('rop4 audio host: option bytes default on (native FS_OptSetFirstValue)', () => {
  // Reversed defaults: `[FS+#0x13] := 1 @0x8e470` (BGM), `[FS+#0x14] := 1
  // @0x8e474` (SFX); boot mirror `@0x98ce4/@0x98ce8`.
  assert.equal(ROP4_OPTION_BGM_FS_OFFSET, 0x13);
  assert.equal(ROP4_OPTION_SFX_FS_OFFSET, 0x14);
  assert.equal(ROP4_OPTION_BGM_REC_OFFSET, 0x01);
  assert.equal(ROP4_OPTION_SFX_REC_OFFSET, 0x02);
  assert.equal(ROP4_OPTION_SOUND_DEFAULT, 1);
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  assert.equal(host.bgmOption, 1);
  assert.equal(host.sfxOption, 1);
  assert.deepEqual(host.setOptionBytes({ bgm: 0, sfx: 0 }), { bgm: 0, sfx: 0 });
  assert.equal(host.bgmOption, 0);
  assert.equal(host.sfxOption, 0);
  assert.deepEqual(host.setOptionBytes({}), { bgm: 1, sfx: 1 });
  assert.throws(() => host.setOptionBytes({ bgm: 256 }), /u8/);
  assert.throws(() => host.setOptionBytes({ sfx: -1 }), /u8/);
});

test('rop4 audio host: BGM option 0 drops plays/restores but never stops', () => {
  // Native: `PlaySound` gate `@0xc9594` + `SM_PlayBgmSound` 0-skip
  // `@0xc94c8`; the store-only `@0xc94d4` arm still records id/active.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.setSceneDefaultBgm(4);
  host.setOptionBytes({ bgm: 0, sfx: 1 });
  const [muted] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(muted.action, 'none');
  assert.equal(muted.reason, 'muted-by-option');
  assert.equal(host.currentBgm, 6, 'the @0xc94d4 state store still records the id, silently');
  const [mutedRestore] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(mutedRestore.action, 'none');
  assert.equal(mutedRestore.reason, 'muted-by-option');
  assert.equal(host.currentBgm, 4);
  // Stops have no gate (`StopSound @0xc9570` is a bare branch): they work muted.
  const [stop] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
  ]);
  assert.equal(stop.action, 'stop');
  assert.equal(host.currentBgm, null);
  // Re-enable: the same effect plays again (no feed staleness).
  host.setOptionBytes({ bgm: 1, sfx: 1 });
  const [replay] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(replay.action, 'play');
  assert.equal(replay.assetId, 1602);
});

test('rop4 audio host: SFX option 0 drops effects without cutting the voice', () => {
  // Native: `PlaySound` gate `@0xc95ac` beq `@0xc95fc` -> `IsEffSound` ->
  // return `@0xc95dc` runs BEFORE `SM_StopEffectSound` — a muted effect
  // neither plays nor cuts its predecessor.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.setOptionBytes({ bgm: 1, sfx: 0 });
  const [muted] = host.consumeEffects([
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(muted.action, 'skip');
  assert.equal(muted.reason, 'muted-by-option');
  host.setOptionBytes({ bgm: 1, sfx: 1 });
  const [replay] = host.consumeEffects([
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(replay.action, 'play');
  assert.equal(replay.assetId, 1650);
});

test('rop4 audio player: muted descriptors create no element; live ones stay full volume', () => {
  // The byte->gain curve is kernel-side (mdaClipSetVolume @0xd90f0 ->
  // CallStaticVoidMethod @0xdc9f8), so the port applies the mute gates and
  // keeps full volume instead of inventing a 20/100 element scale.
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  assert.equal(player.playBgm({ kind: 'bgm', action: 'none', bgmId: 6, reason: 'muted-by-option' }), 'none');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'skip', soundId: 1650, reason: 'muted-by-option' }), 'skip');
  assert.equal(made.length, 0, 'a non-default (muted) option value creates no element at all');
  assert.equal(player.snapshot().liveBgm, false);
  assert.equal(player.snapshot().liveSfx, false);
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  assert.equal(made[0].volume, 1, 'no invented curve: the on-state element keeps full volume');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(made[1].volume, 1, 'SFX likewise keeps full volume when enabled');
  // The native mute gate returns before SM_StopEffectSound: a muted effect
  // must not cut the live voice either.
  assert.equal(player.playSfx({ kind: 'sfx', action: 'skip', soundId: 1650, reason: 'muted-by-option' }), 'skip');
  assert.equal(made.length, 2, 'the muted effect releases nothing');
  assert.equal(made[1].removed, undefined, 'the live voice survives the muted effect');
  assert.equal(player.snapshot().liveSfx, true);
});
});

// --- tests/rop4-audit.test.js ---
await __suiteDescribe("rop4-audit", async () => {
/** RoP4 merge audit: read-only pins for the committed-vs-later disagreements.
 *
 * Every test below PASSES today and reads only committed code + fixtures.
 * Nothing here asserts the buggy behavior itself as correct; each test pins
 * one side (or both sides) of a disagreement with the address that decides
 * it, so the apply plan can flip the code without editing this file:
 * - op35: geometry both sides agree on (width 1, case @0x8b7fc) + the corpus
 *   fact that decides the rewrite (311 chunk-final sites, zero 0xFF).
 * - ending layout: committed {5,39} pinned as CURRENT state + the native
 *   11-byte record (@0x8e2c4/@0x8d530) pinned from the save fixture.
 * - op119/situ: cond-11 sites exist with ids inside op119's written domain
 *   (same gd+0x36e bank) — the reader greedyhead missed.
 * - coverage ranking vs drain marginal, closure base vs restated fixpoint:
 *   both fixtures' numbers pinned side by side (the disagreements are facts).
 * - op60/param: 5 width-5 sites write cell 0; no cond-8 site reads cell 0.
 * - cond-parser whole-corpus exact parse (the select-test catch is dead,
 *   not a mask).
 */


const ROOT = path.dirname(fileURLToPath(__TESTS_URL));
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const scenario = () => read('fixtures/rop4-scenario/scenario.json');

function funcSites(op) {
  const raw = scenario();
  const out = [];
  for (const rec of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      const ops = [];
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        ops.push([o, [...b.subarray(i, i + n)]]);
        i += n;
      }
      ops.forEach(([o, p], j) => {
        if (o === op) out.push({ ops: p, final: j === ops.length - 1 });
      });
    }
  }
  return out;
}

function condSites(code) {
  const raw = scenario();
  const out = [];
  for (const rec of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of rec.conditions.chunks) {
      if (!c.hex) continue;
      let nodes;
      try {
        nodes = parseRoP4ConditionChunk(
          Uint8Array.from(Buffer.from(c.hex, 'hex')), rec.functions.count, {},
        );
      } catch { continue; }
      const walk = (ns) => {
        for (const x of ns) {
          if (x.kind === 'cond' && x.code === code) out.push(x.operands[0]);
          if (x.branches) x.branches.forEach(walk);
        }
      };
      walk(nodes);
    }
  }
  return out;
}

test('rop4 audit: op35 geometry both sides agree on (width 1, case @0x8b7fc)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[35], 1);
  assert.equal(ROP4_FUNCTION_ROUTES[35].addr, 0x8b7fc);
});

test('rop4 audit: op35 corpus decides the rewrite (311 chunk-final, zero 0xFF)', () => {
  const sites = funcSites(35);
  assert.equal(sites.length, 311);
  assert.ok(sites.every((s) => s.final), 'all 311 op35 sites end their chunk');
  const dom = [...new Set(sites.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.ok(!dom.includes(255), 'zero 0xFF sites: TickMovie-35 @0x86d88 hold arm is native-only');
});

test('rop4 audit: ending layout is the fixed 11-byte 2-bit record', () => {
  assert.deepEqual({ ...ROP4_ENDING_LAYOUT }, { bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });
  const layout = read('fixtures/rop4-save/layout.json');
  const lane = layout.records.common.fields.find((f) => f.name === '+0x01');
  assert.equal(lane.len, 0xb, 'Common+0x01 <- gd+0x100 @0x8e2c4/@0x8d530 is 11 bytes');
  assert.equal(Math.ceil(40 * 2 / 8), 10, '2-bit GetSwitchEnd @0x90458 needs >= 10 bytes; 5 cannot hold it');
});

test('rop4 audit: cond-11 reads the bank op119 writes (gd+0x36e)', () => {
  const ids = condSites(11);
  assert.equal(ids.length, 11);
  const fp = read('fixtures/rop4-greedyhead/fingerprints.json');
  const written = new Set(Object.keys(fp.op119.charId).map(Number));
  const hit = [...new Set(ids)].filter((id) => written.has(id));
  // 10 of 11 cond-11 bits share a cell with an op119 corpus write; bit 31
  // has no op119 writer corpus-wide (still cond-readable, writer = save/init).
  assert.deepEqual(hit.sort((a, b) => a - b), [0, 4, 5, 9, 10, 11, 12, 41]);
});

test('rop4 audit: coverage ranking IS the drain marginal (D4 fix landed)', () => {
  const cov = read('fixtures/rop4-coverage/coverage.json');
  assert.deepEqual(cov.ranking.slice(0, 10), [8, 30, 31, 32, 62, 70, 83, 84, 85, 86]);
  const drain = read('fixtures/rop4-drain/drain.json');
  assert.equal(drain.marginal[0].op, 8, 'drain head is op8 post-tail131329 (all remaining marginals 0)');
  // The audit's D4 verdict (rank by marginal drain, keep reachChunks as
  // columns) is implemented: both lists are marginal-drain order over the
  // fixpoint with the merged set, so they agree exactly.
  assert.deepEqual(
    drain.marginal.slice(0, 10).map((m) => m.op), cov.ranking.slice(0, 10),
  );
});

test('rop4 audit: closure base 60/95/14 vs restated fixpoint 134/95/29', () => {
  const closure = read('fixtures/rop4-entry-edges/closure.json');
  assert.equal(closure.sceneCount, 60);
  assert.equal(closure.bankCount, 95);
  assert.equal(closure.endingHitCount, 14);
  const reach2 = read('fixtures/rop4-reach2/reach2.json');
  assert.equal(reach2.restated.scenes.length, 134);
  assert.equal(reach2.restated.newlyReachedEndingsCount, 15);
});

test('rop4 audit: op60 writes param cell 0 (5 sites); cond-8 never reads cell 0', () => {
  const hits = funcSites(60);
  assert.equal(hits.length, 5);
  assert.deepEqual(hits.map((h) => h.ops[4]).sort((a, b) => a - b), [4, 5, 8, 8, 8]);
  const c8 = read('fixtures/rop4-conds/cond-sites.json').sites.filter((s) => s.code === 8);
  assert.equal(c8.length, 141);
  assert.ok(c8.every((s) => s.ops[0] !== 0), 'no cond-8 site reads the one cell a script op writes');
});

test('rop4 audit: 12 formerly-zero-called ops are nonzero in the fixture', () => {
  const cov = read('fixtures/rop4-coverage/coverage.json');
  const byOp = new Map(cov.ops.map((o) => [o.op, o.reachChunks]));
  assert.deepEqual(
    Object.fromEntries([21, 22, 24, 29, 40, 43, 52, 82, 88, 94, 102, 115].map((o) => [o, byOp.get(o)])),
    { 21: 4, 22: 3, 24: 2, 29: 1, 40: 3, 43: 2, 52: 3, 82: 2, 88: 6, 94: 6, 102: 14, 115: 8 },
  );
});

test('rop4 audit: committed cond parser walks the whole corpus exact (catch is dead)', () => {
  const raw = scenario();
  let parsed = 0;
  let failed = 0;
  for (const rec of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of rec.conditions.chunks) {
      if (!c.hex) { parsed += 1; continue; } // 43 empty banks parse trivially
      try {
        parseRoP4ConditionChunk(
          Uint8Array.from(Buffer.from(c.hex, 'hex')), rec.functions.count, {}, ROP4_GEOMETRY,
        );
        parsed += 1;
      } catch { failed += 1; }
    }
  }
  assert.equal(failed, 0);
  assert.equal(parsed, 3894);
});
});

// --- tests/rop4-cash-service.test.js ---
await __suiteDescribe("rop4-cash-service", async () => {
/** Cash satellite persistence and the title-side GameData facade (FS_SaveCashData / FS_LoadCashData). */


const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', __TESTS_URL), 'utf8'));
const encode = (text) => Uint8Array.from(Buffer.from(text, 'utf8'));
const memoryStorage = () => {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
  };
};
const device = (storage, residentGame = () => null) => createRoP4Device({ storage, content, encode, residentGame });

test('Cash load installs and persists only the original fresh-device default', () => {
  const storage = memoryStorage();
  const dev = device(storage);
  assert.equal(dev.fs.isExistCashData(), false);
  assert.equal(dev.fs.loadCashData(), true);
  assert.equal(dev.fs.isExistCashData(), true);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 1]);
  assert.deepEqual(loadRoP4CashHave(storage), new Array(35).fill(0));
  assert.equal(dev.game.getBuyItem(0, 1), 0);
  assert.equal(dev.game.getBuyItem(2, 0), 1);
  assert.equal(dev.game.getBuyItem(2, 1), 0);
  assert.equal(dev.game.getBuyItem(7, 0), -1);
});

test('a corrupt Cash buy record never restores costume unlocks from its otherwise valid have lane', () => {
  const storage = memoryStorage();
  storage.setItem(rop4CashKey(), JSON.stringify({ format: ROP4_CASH_FORMAT, record: [999, 0, 1], have: new Array(35).fill(255) }));
  const dev = device(storage);
  assert.deepEqual(dev.cashHave, new Array(35).fill(0));
  dev.fs.loadCashData();
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 1]);
  assert.deepEqual(loadRoP4CashHave(storage), new Array(35).fill(0));
});

test('the Cash setter follows native lane/index gates and writes only at the save boundary', () => {
  const storage = memoryStorage();
  const dev = device(storage);
  dev.fs.loadCashData();
  dev.game.setBuyItem(0, 1, 1);
  dev.game.setBuyItem(0, 2, 1);
  dev.game.setBuyItem(1, 2, 1);
  dev.game.setBuyItem(2, 1, 1);
  dev.game.setBuyItem(0, 3, 1);
  dev.game.setBuyItem(2, 2, 1);
  dev.game.setBuyItem(7, 0, 1);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 1], 'SetBuyItem changes memory; FS_SaveDataType persists');
  assert.equal(dev.fs.saveDataType(1), true);
  assert.deepEqual(loadRoP4Cash(storage), [6, 4, 3]);
  const reloaded = device(storage);
  assert.deepEqual([0, 1, 2].map((type) => reloaded.game.getBuyItem(type, type === 2 ? 1 : 2)), [1, 1, 1]);
});

test('C22 reads title resident GameData and follows a replacement playing session', () => {
  const storage = memoryStorage();
  let resident = { buyFlagCash4: 6, buyBonus4: 3, buyItems: [1, 1], costumeHave4: new Array(35).fill(0) };
  const dev = device(storage, () => resident);
  assert.equal(dev.game.getBuyItem(0, 1), 1);
  assert.equal(dev.game.getBuyItem(0, 2), 1);
  dev.game.setBuyItem(1, 2, 1);
  assert.equal(resident.buyBonus4, 7);
  resident.costumeHave4[17] = 0xc3;
  assert.equal(dev.fs.saveCashData(), true);
  resident = { buyFlagCash4: 0, buyBonus4: 0, buyItems: [0, 0], costumeHave4: new Array(35).fill(0) };
  assert.equal(dev.game.getBuyItem(0, 1), 0);
  assert.equal(dev.fs.loadCashData(), false);
  assert.equal(resident.buyFlagCash4, 6);
  assert.equal(resident.buyBonus4, 7);
  assert.deepEqual(resident.buyItems, [1, 1]);
  assert.equal(resident.costumeHave4[17], 0xc3);
});

test('cold-title collection purchases share the device Cash/costume bank and survive reload', () => {
  const storage = memoryStorage();
  const dev = device(storage);
  const svc = createCollectServices({ device: dev, content, storage: () => storage });
  svc.fs.loadCashData();
  svc.game.setBuyItem(0, 2, 1);
  svc.game.setHaveCostume(2, 3, 4, 1);
  assert.equal(svc.fs.saveDataType(2), true);
  assert.equal(loadRoP4Cash(storage)[0], 4);
  assert.deepEqual(loadRoP4CashHave(storage), dev.cashHave);
  const reloaded = createCollectServices({ device: device(storage), content, storage: () => storage });
  assert.equal(reloaded.game.getBuyItem(0, 2), 1);
  for (let part = 0; part < 5; part += 1) assert.equal(reloaded.game.getHaveCostume(2, 3, part), 1);
  assert.equal(reloaded.game.getHaveCostume(2, 2, 4), 0, 'another costume stays unpurchased');
});

test('native delete-data operations keep the independent Cash satellite intact', () => {
  const storage = memoryStorage();
  const have = new Array(35).fill(0);
  have[7] = 0x81;
  saveRoP4Cash(storage, [6, 3, 3], { have });
  const dev = device(storage);
  dev.fs.removeAllDFile();
  dev.fs.removeAllKFile();
  dev.fs.removeCommonDGameData();
  assert.deepEqual(loadRoP4Cash(storage), [6, 3, 3]);
  assert.deepEqual(loadRoP4CashHave(storage), have);
});
});

// --- tests/rop4-charactermenu.test.js ---
await __suiteDescribe("rop4-charactermenu", async () => {
/** RoP4 character-menu overlay: unit pins for src/render/rop4/charactermenu.js.
 *
 *  Every served byte is cross-checked against the committed decoders
 *  (`controls.js` rects/art/dispatch, `uiscene.json` fixture labels) —
 *  never against itself. No DOM, no VM, no pixels.
 */


test('rop4 charactermenu: logical playfield is the pack 400x240', () => {
  assert.deepEqual({ ...ROP4_CHARMENU_LOGICAL }, { w: 400, h: 240 });
});

test('rop4 charactermenu: 9 entries 4..12, rects/art/labels byte-equal to the committed decoders', () => {
  const layout = layoutCharacterMenu4();
  assert.equal(layout.entries.length, 9);
  assert.deepEqual(layout.entries.map((e) => e.comp), [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const cell = CONTROLS_ROP4.find((c) => c.control === 'submenu-cell');
  const wantLabels = {
    4: '00_c_icontalk', 5: '01_m_bg', 6: '01_m_hand', 7: '01_m_chang',
    8: '01_m_inven', 9: '01_m_collect', 10: '01_m_time', 11: '01_m_map', 12: '01_m_menu',
  };
  for (const entry of layout.entries) {
    assert.deepEqual({ ...entry.rect }, { ...cell.rect[`comp${entry.comp}`] },
      `comp${entry.comp} rect must equal controls.js submenu-cell`);
    assert.equal(entry.art, cell.art[`comp${entry.comp}`],
      `comp${entry.comp} art must equal controls.js wire id`);
    assert.equal(entry.label, wantLabels[entry.comp],
      `comp${entry.comp} label must equal the blob label`);
    assert.match(entry.staged, /^df189\d_0 \(def = wire \d+ \+ 1945\)$/,
      `comp${entry.comp} staged ref must name the ui.json container`);
  }
  // Art ids are the staged submenu bank (ui.json controls-wire surface).
  assert.deepEqual(layout.entries.map((e) => e.art), [1, 8, 9, 10, 11, 12, 13, 14, 15]);
});

test('rop4 charactermenu: dispatch mapping equals SUBMENU_COMP_ROP4 release arms', () => {
  const layout = layoutCharacterMenu4();
  for (const entry of layout.entries) {
    const arm = SUBMENU_COMP_ROP4.release.find((r) => r.comp === entry.comp);
    assert.ok(arm, `comp${entry.comp} has a release arm`);
    assert.equal(entry.selectMenu, arm.selectMenu);
    assert.equal(entry.releaseAddr, arm.addr);
  }
  // SelectMenu index order pinned to slot words (controls.js corrected table).
  assert.equal(SELECT_MENU_ROP4[5].target, 0x973c4);
  assert.equal(SELECT_MENU_ROP4[6].target, 0x972bc);
});

test('rop4 charactermenu: comp5 inert with a 0x0 box; comp6/7 twins', () => {
  const layout = layoutCharacterMenu4();
  const bg = layout.entries.find((e) => e.comp === 5);
  assert.deepEqual(bg.dest, { kind: 'inert' });
  assert.equal(bg.selectMenu, null);
  assert.deepEqual({ ...bg.rect }, { x: 351, y: 1, w: 0, h: 0 });
  const hand = layout.entries.find((e) => e.comp === 6);
  const chang = layout.entries.find((e) => e.comp === 7);
  assert.deepEqual({ ...hand.rect }, { ...chang.rect });
  assert.equal(hand.selectMenu, chang.selectMenu);
  assert.equal(hand.selectMenu, 0);
});

test('rop4 charactermenu: hit-test is the inclusive AABB over native rects', () => {
  const layout = layoutCharacterMenu4();
  const centers = { 4: [67, 218], 6: [379, 25], 8: [381, 78], 9: [382, 118], 10: [381, 192], 11: [380, 157], 12: [382, 226] };
  for (const [comp, [x, y]] of Object.entries(centers)) {
    const hit = characterMenuHitAt(layout, x, y);
    assert.ok(hit, `center (${x},${y}) hits comp${comp}`);
    assert.equal(hit.comp, Number(comp));
    assert.ok(touchInRegion4(x, y, hit.rect.x, hit.rect.y, hit.rect.w, hit.rect.h));
  }
  // Inclusive edges: top-left corner of the comp-12 rect hits.
  assert.equal(characterMenuHitAt(layout, 366, 215)?.comp, 12);
  // Misses and non-integers.
  assert.equal(characterMenuHitAt(layout, 200, 120), null);
  assert.equal(characterMenuHitAt(layout, 382.5, 226), null);
  // Comp-5 anchor hits inert (native DEFAULT @0x97514 arm).
  const bgHit = characterMenuHitAt(layout, 351, 1);
  assert.equal(bgHit?.comp, 5);
  assert.equal(selectCharacterMenuAt(layout, 351, 1).outcome, 'inert');
});

test('rop4 charactermenu: state-4 ENTRY is comp12 -> SelectMenu(6,1) @0x97614 -> SetGFState(4) @0x97488', () => {
  // FIXED (system-menu build): this test pinned the CLOSE path
  // (CHARMENU_CLOSE_ROP4 `{comp:12, dismissAddr:0x97458}` + outcome 'close' =
  // dismiss to play) — the ingame-menu audit's CRITICAL defect: @0x97458 is
  // the ENTER-state-4 tail (StopSound + AllTimerPause + SetGFState(4)), NOT
  // a dismiss, and comp 12 hid Save/Option/Help/Title. Move BACK means:
  // re-typing CHARMENU_SYSTEM_MENU_ROP4 as the old close object + the
  // {kind:'close'} dest re-shuts the system menu out of play (and the
  // CHARMENU_CLOSE_DISPATCH_ROP4 stays only the host back-to-play word).
  assert.deepEqual({ ...CHARMENU_SYSTEM_MENU_ROP4 }, {
    comp: 12, selectMenu: 6, r2: 1, selectAddr: 0x972bc, enterAddr: 0x97458,
    setState4Addr: 0x97484, setGFStateAddr: 0x96d00, releaseAddr: 0x97614,
  });
  assert.equal(CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, 'menu:system-menu-open');
  assert.equal(CHARMENU_CLOSE_DISPATCH_ROP4, 'menu:character-menu-close');
  const layout = layoutCharacterMenu4();
  const out = selectCharacterMenuAt(layout, 382, 226);
  assert.equal(out.outcome, 'system-menu');
  assert.equal(out.comp, 12);
  assert.equal(out.selectMenu, 6);
  assert.equal(out.dispatch, CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4);
  assert.match(out.via, /SetGFState\(4\) @0x97488/);
});

test('rop4 charactermenu: comp8 inven is served by the inventory frame, not fail-closed', () => {
  // the frame side is the native Inventory frame now (frames/inventory.js, opened by GameFrame::SelectMenu(1) = ChangeFrame(2, 3));
  // the overlay keeps its own open dispatch word
  assert.equal(CHARMENU_INVENTORY_COMP_ROP4, 8);
  assert.equal(CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4, 'menu:inventory-open');
  const layout = layoutCharacterMenu4();
  const inven = layout.entries.find((e) => e.comp === 8);
  assert.deepEqual(inven.dest, { kind: 'inventory' });
  assert.equal(inven.selectMenu, 1);
  assert.equal(inven.releaseAddr, 0x9767c);
  const out = selectCharacterMenuAt(layout, 381, 78);
  assert.equal(out.outcome, 'inventory');
  assert.equal(out.comp, 8);
  assert.equal(out.selectMenu, 1);
  assert.equal(out.dispatch, CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4);
});

test('rop4 charactermenu: every entry routes its native outcome (fail-closed map empty; closed gates lock)', () => {
  // FIXED (system-menu build): comp 4 'menu:unbuilt-talk-confirm', comps 6/7
  // 'menu:unbuilt-hand-change', comp 9 'menu:unbuilt-collection' and comp 11
  // 'menu:unbuilt-map' all LEFT this map for their native outcomes (icontalk
  // event 4 @0x973e4, ChangeCursorType @0x949b8, hub (2,4) @0x97358, minimap
  // (2,15) @0x973b8); comp 12 left 'close'. Move BACK means: restoring any
  // reason re-breaks the live route in layoutCharacterMenu4/
  // selectCharacterMenuAt (the dest kinds + aliases become the only claim).
  assert.deepEqual({ ...CHARMENU_FAIL_CLOSED_ROP4 }, {});
  const layout = layoutCharacterMenu4();
  const open = { menuFlags4: [0, 0, 0], mapId: 163 };
  assert.deepEqual(
    { 4: 'icontalk', 6: 'cursor', 7: 'cursor', 8: 'inventory', 9: 'collect', 10: 'timeline', 11: 'map', 12: 'system-menu' },
    Object.fromEntries([4, 6, 7, 8, 9, 10, 11, 12].map((comp) => {
      const spots = { 4: [67, 218], 6: [379, 25], 7: [379, 25], 8: [381, 78], 9: [382, 118], 10: [381, 192], 11: [380, 157], 12: [382, 226] };
      return [comp, selectCharacterMenuAt(layout, ...spots[comp], open).outcome];
    })),
  );
  assert.equal(selectCharacterMenuAt(layout, 382, 118, { menuFlags4: [1, 0, 0], mapId: 163 }).dispatch,
    CHARMENU_LOCK_POPUP_DISPATCH_ROP4, 'comp 9 with gd+0x1878 != 0 -> SetMenuLockPop @0x95228 (@0x97318)');
  assert.equal(selectCharacterMenuAt(layout, 380, 157, { menuFlags4: [0, 0, 0], mapId: 0 }).outcome, 'lock-popup',
    'comp 11 with map row == 0 locks (@0x973a8)');
  assert.equal(selectCharacterMenuAt(layout, 200, 120).dispatch, CHARMENU_MISS_DISPATCH_ROP4);
  assert.equal(CHARMENU_OPEN_DISPATCH_ROP4, 'menu:character-menu-open');
  assert.equal(CHARMENU_INERT_DISPATCH_ROP4, 'menu:character-menu-inert');
  assert.equal(CHARMENU_ICONTALK_DISPATCH_ROP4, 'menu:icontalk-event');
  assert.equal(CHARMENU_CURSOR_DISPATCH_ROP4, 'menu:cursor-type');
  assert.equal(CHARMENU_COLLECT_OPEN_DISPATCH_ROP4, 'menu:collect-open');
  assert.equal(CHARMENU_MAP_OPEN_DISPATCH_ROP4, 'menu:minimap-open');
});

test('rop4 charactermenu: comp10 time is served by the timeline frame, not fail-closed', async () => {
  // FIXED (timeline build): was 10: 'menu:unbuilt-timeline' (comp 10
  // fail-closed, frame (2,14) ABSENT). The native arm is SelectMenu(3)
  // @0x973ec -> ChangeFrame(2,14) @0x97444 gated on [gd+0x1879]==0 @0x97404 /
  // [gd+0x192b] @0x97420 (host applies; timeline-build.md §3). Move BACK
  // means: deleting the 'timeline' dest branch + alias re-orphan the frame
  // and this test fails on the missing dispatch word.
  const { ROP4_TIMELINE_FRAME } = await import("../../../src/packs/rop4/legacy-v1/render/timeline.js");
  assert.equal(CHARMENU_TIMELINE_COMP_ROP4, 10);
  assert.equal(CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, 'menu:timeline-open');
  assert.deepEqual([ROP4_TIMELINE_FRAME.verb, ROP4_TIMELINE_FRAME.frame], [2, 14]);
  const layout = layoutCharacterMenu4();
  const time = layout.entries.find((e) => e.comp === 10);
  assert.deepEqual(time.dest, { kind: 'timeline' });
  assert.equal(time.selectMenu, 3);
  assert.equal(time.releaseAddr, 0x97654);
  const out = selectCharacterMenuAt(layout, 381, 192);
  assert.equal(out.outcome, 'timeline');
  assert.equal(out.comp, 10);
  assert.equal(out.selectMenu, 3);
  assert.equal(out.dispatch, CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4);
});

test('rop4 charactermenu: gate respected — opens at idle, refuses off-idle', () => {
  assert.equal(characterMenuGateOpen4(null), true);
  assert.equal(characterMenuGateOpen4(undefined), true);
  assert.equal(characterMenuGateOpen4('route'), false);
  assert.equal(characterMenuGateOpen4('dialogue'), false);
  const menu = createCharacterMenu4();
  assert.equal(menu.isOpen(), false);
  assert.equal(menu.open('route'), false);
  assert.equal(menu.isOpen(), false);
  assert.equal(menu.open(null), true);
  assert.equal(menu.isOpen(), true);
  assert.equal(menu.close(), true);
  assert.equal(menu.isOpen(), false);
});

test('rop4 charactermenu: draw records carry staged refs, never pixels', () => {
  const layout = layoutCharacterMenu4();
  const desc = describeCharacterMenuDraw(layout);
  assert.equal(desc.calls.length, 18);
  const cells = desc.calls.filter((c) => c.kind === 'char-menu-cell');
  assert.deepEqual(cells.map((c) => c.comp), [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const cellCall of cells) {
    assert.match(cellCall.staged, /^STAGED:df189\d_0 /);
    assert.match(cellCall.chrome, /host chrome/);
  }
  assert.match(desc.transparency, /0x0000.*opaque/);
  assert.match(desc.geometry, /blob rects/);
});
});

// --- tests/rop4-collectdetail-wired.test.js ---
await __suiteDescribe("rop4-collectdetail-wired", async () => {
/** RoP4 CollectDetail (2,6) WIRED: endings detail paint (src/render/rop4/
 *  collectdetail.js, on the shared src/render/rop4/detailframe.js scene-6
 *  frame) + touch (src/ui/rop4/collectdetail.js) against the native
 *  CollectDetail contract (ctor @0x54e88, Init @0x54954 arm 3, PD_SetInfo
 *  @0x53558, PreRender @0x53390, PostRender @0x5438c, onReleasedComponent
 *  @0x54120 — collectdetail.md + tests/rop4-collectdetail-faithful.test.js):
 *  title "%02d."+CSV title at W/2+24,H/2-62, the table2 locked copy
 *  ([m_pCSVData+0x1c] + category*24 + 0xc @0x53a38 = chars[category].job) at
 *  W/2-76,H/2-27 in BOTH states, the unlocked dsc (+12 -> [0xd0] @0x53a58)
 *  at W/2-76,H/2-5 wrap 220 iff unlocked, the df(531+tailU16)_0 picture
 *  (PD_LoadPicture @0x540d4) iff unlocked AND tailU16 != -1 (locked skips
 *  the art block @0x53a40), the 0xbe-dim zoom at W/2+25,H/2 with the @0x54140
 *  comp-14-only gate, prev/next clamped to the caller tab's active list
 *  (MoveCur @0xab980 @0x542bc/@0x54268), back ChangeFrame(3,8) @0x542e4,
 *  close (4,2) @0x542a8, NO native SFX, and the seen-write
 *  SetSwitchEnd(id,2) @0x92f7c @0x5397c on open/nav iff the switch is 1.
 *
 *  Every comp rides the LIVE halves (400x240 -> 800x480 shifts anchored
 *  comps exactly (+200,+120)); the base page paints ZERO pixels (text is
 *  host-text-pass data, chrome is unstaged UI-auto art) and the zoom paints
 *  the decoded dim + staged picture bytes only. Staged bytes are verified by
 *  size/sha256 below (df619_0 for ending 25); the two missing picture
 *  records (df554_0/df589_0) fail closed by name (dim-only zoom). No image
 *  is opened anywhere; no browser run; no git.
 *
 *  Synthetic gd+0x100 bank (through the @0x8fe70 fold, never hand-baked):
 *  ids {0:1, 5:2, 6:1, 25:1, 36:2} over the real served catalog.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');

/** Staged picture bytes, byte-verified (size/sha256 pinned per record). */
function stagedRecord(name) {
  const raw = fs.readFileSync(path.join(IMG, `${name}.json`));
  return {
    raw,
    size: raw.length,
    sha256: crypto.createHash('sha256').update(raw).digest('hex'),
    doc: JSON.parse(raw.toString('utf8')),
  };
}
const DF619 = stagedRecord('df619_0'); // ending 25 (tailU16 88): 531+88 = 619
const RECORDS = new Map([[DF619.doc.asset, DF619.doc]]);

function blankTarget(w = SCREEN_ROP4.w, h = SCREEN_ROP4.h) {
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}

/** Synthetic live gd+0x100 bank through the model's own writer (@0x8fe70 arith). */
function syntheticBank() {
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  setRoP4EndSwitch(bank, 0, 1); // no-art death, unread
  setRoP4EndSwitch(bank, 5, 2); // no-art death, seen
  setRoP4EndSwitch(bank, 6, 1); // art ending (tail 23), unread — record MISSING
  setRoP4EndSwitch(bank, 25, 1); // art ending (tail 88), unread — record STAGED
  setRoP4EndSwitch(bank, 36, 2); // art ending (tail 203), seen
  return bank;
}

function membersModel() {
  return buildRoP4CollectionModel({
    endings: CONTENT.endings,
    endingBank: new Array(ROP4_ENDING_BANK_BYTES).fill(0),
  });
}

function membersOf(tab) {
  return membersModel().tabs[tab].members;
}

function planOf(over = {}) {
  return buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 25, bank: syntheticBank(),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars },
    list: membersOf(1), // e02 [6, 18, 25, 35]
    ...over,
  });
}

function controllerOf(over = {}) {
  const bank = over.bank ?? syntheticBank();
  return createRoP4CollectDetailController({
    bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: membersOf(1), endingId: 25, caller: 8, tab: 1, page: 0, ...over,
  });
}

/* ---------------- 0. staged bytes: size/sha256, 5 staged + 2 named -------- */

test('staged picture bytes verified by size/sha256: 5 staged, df554_0/df589_0 missing (fail closed by name)', () => {
  assert.equal(DF619.size, 1075, 'df619_0.json byte length');
  assert.equal(DF619.sha256, '7bdd3515e1225e953c4af6cd73b3ce6e40dc494cc76c487acbb28ccb79111668', 'df619_0.json sha256');
  assert.equal(DF619.doc.asset, 'df619_0');
  assert.equal(DF619.doc.children.length, 1);
  assert.deepEqual({ w: DF619.doc.children[0].w, h: DF619.doc.children[0].h },
    { w: 8, h: 10 }, 'ending-25 picture child dims');
  // The other art endings resolve the same 531+tail formula (audit §2.2):
  assert.deepEqual(ROP4_COLLECTDETAIL_ART_ENDINGS,
    { 6: 23, 18: 58, 25: 88, 36: 203, 37: 287, 38: 288, 39: 211 });
  assert.equal(ROP4_COLLECTDETAIL_IMAGE_BASE, 531, 'PD_LoadPicture add #0x210 / add #3 @0x540cc-@0x540d0');
  for (const [ending, tail] of Object.entries(ROP4_COLLECTDETAIL_ART_ENDINGS)) {
    const name = `df${ROP4_COLLECTDETAIL_IMAGE_BASE + tail}_0`;
    const staged = fs.existsSync(path.join(IMG, `${name}.json`));
    if (Number(ending) === 6 || Number(ending) === 18) {
      assert.equal(staged, false, `${name} (ending ${ending}) has no staged pixels -> dim-only zoom, named`);
    } else {
      assert.equal(staged, true, `${name} (ending ${ending}) staged -> zoom paints its child0`);
    }
  }
});

/* ---------------- 1. live halves ---------------- */

test('400x240 -> 800x480 shifts every anchored comp + text/zoom exactly (+200,+120)', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  assert.equal(a.comps.length, 20, 'scene 6: 20 comps (5040..5611, collectdetail §1.1)');
  assert.equal(a.frame, 'CollectDetail');
  assert.deepEqual(a.changeFrame, [2, 6]);
  assert.equal(a.caller, 8);
  let anchored = 0;
  for (let i = 0; i < 20; i += 1) {
    const ca = a.comps[i];
    const cb = b.comps[i];
    assert.equal(cb.comp, ca.comp, 'native comp index carried');
    assert.equal(cb.blobAt, ca.blobAt, 'blob byte offset carried');
    assert.equal(cb.art, ca.art, 'wire art carried');
    if (ca.anchored) {
      anchored += 1;
      assert.equal(cb.x - ca.x, 200, `comp ${ca.comp} x shift`);
      assert.equal(cb.y - ca.y, 120, `comp ${ca.comp} y shift`);
      if (ca.rect) {
        assert.equal(cb.rect.x - ca.rect.x, 200, `comp ${ca.comp} rect x shift`);
        assert.equal(cb.rect.y - ca.rect.y, 120, `comp ${ca.comp} rect y shift`);
        assert.equal(cb.rect.w, ca.rect.w, 'rect w/h are blob constants, not device-scaled');
        assert.equal(cb.rect.h, ca.rect.h);
      }
    } else {
      assert.deepEqual([ca.x, ca.y, cb.x, cb.y], [0, 0, 0, 0], `comp ${ca.comp} bg has no half anchor`);
    }
  }
  assert.equal(anchored, 16, 'comps 2..15 + 18/19 ride the live halves');
  assert.deepEqual([a.texts.title.x, a.texts.title.y], [224, 58], 'W/2+24,H/2-62 (@0x543ec/@0x543f0)');
  assert.deepEqual([b.texts.title.x, b.texts.title.y], [424, 178]);
  assert.deepEqual([a.texts.header.x, a.texts.header.y], [124, 93], 'W/2-76,H/2-27 (@0x5446c/@0x54470)');
  assert.deepEqual([b.texts.header.x, b.texts.header.y], [324, 213]);
  assert.deepEqual([a.texts.body.x, a.texts.body.y], [124, 115], 'W/2-76,H/2-5 (@0x544e0/@0x544e8)');
  assert.deepEqual([b.texts.body.x, b.texts.body.y], [324, 235]);
  assert.equal(a.texts.body.wrapWidth, 220, 'wrap 0xdc @0x544ec');
  assert.deepEqual([a.image.zoom.x, a.image.zoom.y], [225, 120], 'W/2+25,H/2 (@0x54548/@0x5454c)');
  assert.deepEqual([b.image.zoom.x, b.image.zoom.y], [425, 240]);
  assert.equal(a.image.zoom.dimAlpha, 0xbe, 'dim alpha @0x54508');
  assert.equal(a.image.zoom.topComp, 14, 'comp 14 on top @0x54564');
  assert.throws(() => buildRoP4CollectDetail({ endingId: 25, bank: [], tables: { endings: [], chars: [] }, list: [25] }),
    /DEVICE-DERIVED.*never baked/, 'no display halves -> fail closed (no default size)');
  assert.throws(() => planOf({ w: 400, h: 0 }), /DEVICE-DERIVED/);
});

/* ---------------- 2. locked vs unlocked copy ---------------- */

test('locked ending: title + table2 copy, NO body, NO picture; unlocked: + body + picture record', () => {
  const bank = syntheticBank();
  setRoP4EndSwitch(bank, 0, 0); // id 0 locked for this test (the gallery test keeps it unread)
  const locked = buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 0, bank,
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(0),
  });
  assert.equal(locked.field, 0, 'GetSwitchEnd @0x90458 reads 0 (the READER decides)');
  assert.equal(locked.unlocked, false);
  assert.equal(roP4CollectDetailNumberText(0), '01.', 'sprintf "%02d." @0x539c0 (id+1, width 2)');
  assert.equal(locked.texts.title.text, `01.${CONTENT.endings[0].title}`, 'strcat CSV title +4 @0x53a08 (both states)');
  const e0cat = CONTENT.endings[0].category;
  assert.equal(e0cat, 2, 'ending 0 column 1 (served category)');
  assert.equal(locked.texts.header.text, CONTENT.chars[e0cat].job, 'table2 [0x1c] + cat*24 + 0xc @0x53a38 = chars[2].job');
  assert.equal(locked.texts.header.text, roP4CollectDetailLockedCopy(CONTENT.chars, e0cat));
  assert.equal(locked.texts.body.text, null, 'locked jumps to @0x53ddc (@0x53a40) — no [0xd0]; the [0xd8] null-read @0x54580 draws nothing');
  assert.equal(locked.image.tailU16, -1, 'ending 0 scene -1 (no art)');
  assert.equal(locked.image.compActive, false, 'comp 13 hidden @0x53fb0');
  assert.equal(locked.image.record, null);
  assert.equal(locked.image.zoomed, false);
  assert.deepEqual([locked.texts.title.colors.font, locked.texts.title.colors.outline], [0x00222222, 0x00cbc4ba]);
  assert.deepEqual([locked.texts.header.colors.font, locked.texts.header.colors.outline], [0x00260b00, 0x00645a4e]);
  assert.equal(ROP4_COLLECTDETAIL_COLORS.body.font, 0x00222222);
  assert.equal(ROP4_COLLECTDETAIL_COLORS.body.outline, 0x00948b7f);

  const open = planOf({ bank }); // ending 25, value 1 (unlocked)
  assert.equal(open.field, 1);
  assert.equal(open.unlocked, true);
  assert.equal(open.texts.title.text, `26.${CONTENT.endings[25].title}`);
  assert.equal(open.texts.header.text, CONTENT.chars[0].job, 'the [0xcc] store @0x53a3c is UNCONDITIONAL — the header shows unlocked too');
  assert.equal(open.texts.body.text, CONTENT.endings[25].dsc, 'unlocked description +12 -> [0xd0] @0x53a58');
  assert.equal(open.image.tailU16, 88);
  assert.equal(open.image.record, 'df619_0', 'LoadGbm(531+88) @0x540d4');
  assert.equal(open.image.compActive, true, 'comp 13 enabled @0x53a80..@0x53a88');
  assert.equal(open.image.zoomed, false);
  assert.match(open.image.pixelsFailClosed, /^df619_0: /);

  // A locked ART ending (id 6, tail 23): comp 13 stays hidden (the @0x53a40
  // jump skips the art block) — locked paints the copy and no picture.
  const lockedArt = buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 6, bank: new Array(ROP4_ENDING_BANK_BYTES).fill(0),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(1),
  });
  assert.equal(lockedArt.image.tailU16, 23, 'tailU16 carried as reader evidence');
  assert.equal(lockedArt.image.compActive, false, 'locked -> comp 13 hidden (art block skipped)');
  assert.equal(lockedArt.image.record, null);
  assert.equal(lockedArt.texts.header.text, CONTENT.chars[CONTENT.endings[6].category].job);
});

/* ---------------- 3. pixels: base 0, zoom paints dim + staged picture ------ */

test('unlocked base paints 0; zoomed paints the 0xbe dim + the staged df619_0 child (black opaque)', () => {
  const bank = syntheticBank();
  const base = planOf({ bank });
  const t0 = blankTarget();
  const r0 = paintRoP4CollectDetail(base, { target: t0, records: RECORDS });
  assert.equal(r0.paintedPixels, 0, 'base page: text is host-pass data, chrome unstaged, picture only in zoom');
  assert.equal(r0.dimmed, false);
  assert.equal(countRop4PaintedPixels(t0.data, 400 * 240), 0, 'blank canvas scores 0');

  const zoomed = planOf({ bank, zoomed: true });
  assert.equal(zoomed.image.zoomed, true, '[this+0x94] == 1');
  const t1 = blankTarget();
  const r1 = paintRoP4CollectDetail(zoomed, { target: t1, records: RECORDS });
  assert.equal(r1.dimmed, true);
  assert.equal(r1.dimAlpha, 0xbe);
  assert.equal(r1.picturePainted, true);
  assert.deepEqual(r1.placedAt, { x: 225, y: 120, w: 8, h: 10 }, 'top-left at W/2+25,H/2 (@0x54548/@0x5454c -> @0x9e7a8)');
  // The staged child expands to 28 opaque of 80 (52 key, 3 black-opaque).
  const rgba = expandStagedChild(DF619.doc.children[0]);
  let opaque = 0;
  for (let i = 0; i < 80; i += 1) if (rgba[i * 4 + 3] !== 0) opaque += 1;
  assert.equal(opaque, 28);
  assert.equal(r1.paintedPixels, 28, 'every non-key source pixel lands (key-only alpha)');
  assert.equal(countRop4PaintedPixels(t1.data, 400 * 240), 25, 'canvas counts the 25 non-black (black scores 0, dim scores 0)');
  // Black 0x0000 is OPAQUE: dark picture pixels land at full alpha (they
  // would carry the dim alpha 0xbe if the blit skipped them).
  let darkOpaque = 0;
  let exactBlack = 0;
  let dimOnly = 0;
  for (let i = 0; i < 400 * 240; i += 1) {
    const a = t1.data[i * 4 + 3];
    const s = t1.data[i * 4] + t1.data[i * 4 + 1] + t1.data[i * 4 + 2];
    if (a === 255 && s <= 30) darkOpaque += 1;
    if (a === 255 && s === 0) exactBlack += 1;
    if (a === 0xbe && s === 0) dimOnly += 1;
  }
  assert.equal(darkOpaque, 3, 'pack-4 black-opaque: 3 near-black picture pixels land at full alpha');
  assert.ok(exactBlack >= 1, 'at least one literal (0,0,0,255) picture pixel lands');
  assert.equal(dimOnly, 400 * 240 - 28, 'everything else is the 0xbe dim (fullscreen FillRect @0x54508)');
  assert.equal(r1.failClosedByCount, 20 + 11 + 1, '20 comps + 11 chrome + the picture record named');
});

/* ---------------- 4. zoom toggles on comp 13/14 (+ the @0x54140 gate) ------ */

test('comp 13 raises the zoom (dim toggles), the @0x54140 gate keeps only comp 14, comp 14 closes then pops', () => {
  const bank = syntheticBank();
  const ctl = controllerOf({ bank });
  const display = { w: 400, h: 240 };
  const d = ctl.detailPlan(display);
  const pic = d.comps.find((c) => c.comp === 13);
  const back = d.comps.find((c) => c.comp === 14);
  const zoomed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, display);
  assert.equal(zoomed.action, 'detail-picture');
  assert.equal(zoomed.record, 'df619_0');
  assert.equal(zoomed.sfx, null, 'no native SFX in @0x54120');
  assert.equal(ctl.snapshot().zoomed, true);
  const zd = ctl.detailPlan(display);
  assert.equal(zd.image.zoomed, true);
  const t1 = blankTarget();
  const r1 = paintRoP4CollectDetail(zd, { target: t1, records: RECORDS });
  assert.equal(r1.paintedPixels, 28, 'zoomed plan paints the picture');
  assert.equal(r1.dimmed, true, '... and the dim');
  // The zoom gate swallows everything but comp 14.
  const swallowed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, display);
  assert.equal(swallowed.action, 'none');
  assert.match(swallowed.note, /@0x54140/);
  const closed = ctl.tap(back.rect.x + 2, back.rect.y + 2, display);
  assert.equal(closed.action, 'detail-zoom-close', 'comp 14 dismisses the picture first (PD_FreePicture @0x54098)');
  assert.equal(ctl.snapshot().zoomed, false);
  const t0 = blankTarget();
  const r0 = paintRoP4CollectDetail(ctl.detailPlan(display), { target: t0, records: RECORDS });
  assert.equal(r0.paintedPixels, 0, 'unzoomed plan paints nothing again');
  assert.equal(r0.dimmed, false, 'the dim toggles off with the zoom');
  assert.equal(countRop4PaintedPixels(t0.data, 400 * 240), 0);
  const pop = ctl.tap(back.rect.x + 2, back.rect.y + 2, display);
  assert.deepEqual([pop.action, pop.verb, pop.sub], ['detail-back', 3, 8], 'second comp-14 tap pops ChangeFrame(3,8) @0x542e4');

  // No-art / locked rows: comp 13 takes no tap (@0x53fb0 hidden arm).
  const plain = createRoP4CollectDetailController({
    bank: syntheticBank(), endings: CONTENT.endings, chars: CONTENT.chars,
    list: membersOf(0), endingId: 0, caller: 8,
  });
  assert.equal(plain.detailPicture().action, 'none');
  assert.match(plain.detailPicture().note, /@0x53fb0/);
});

/* ---------------- 5. the seen-write: 2 iff 1, gallery repaints from it ----- */

test('open writes SetSwitchEnd(id,2) @0x5397c iff the switch was 1; the gallery repaint follows the reader', () => {
  const bank = syntheticBank(); // {0:1, 5:2, 6:1, 25:1, 36:2}
  const model = membersModel();
  const gallery = createRoP4GalleryController({ model, endingBank: bank, tab: 0 });
  const before = gallery.plan({ w: 400, h: 240 });
  assert.equal(before.cells[0].display.state, 1, 'id 0 value 1 paints state 1 (@0xd2f9c)');
  const tap = gallery.tapCell(0); // id 0: gallery writes 2 @0xd4c8c
  assert.equal(tap.markedSeen, true);
  assert.equal(getRoP4EndSwitch(bank, 0), 2);
  const detail = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8, tab: tap.detail.tab, page: tap.detail.page,
  });
  assert.equal(detail.opened().markedSeen, false, 'the gallery tap already wrote 2 — PD_SetInfo @0x5397c (iff 1) sees 2');
  assert.equal(detail.opened().valueAfter, 2);
  const after = gallery.plan({ w: 400, h: 240 });
  assert.equal(after.cells[0].display.state, 0, 'the repaint follows the READER: id 0 now paints state 0 (@0xd2f28)');

  // Direct opens: 1 -> marked, 2/0 -> untouched (native fall-through arms).
  const b2 = syntheticBank();
  const unread = createRoP4CollectDetailController({
    bank: b2, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(1), endingId: 25, caller: 8,
  });
  assert.equal(unread.opened().markedSeen, true, 'field 1 -> SetSwitchEnd(id,2) @0x92f7c @0x5397c');
  assert.equal(getRoP4EndSwitch(b2, 25), 2, 'the live gd+0x100 record carries the seen bit');
  const seen = createRoP4CollectDetailController({
    bank: b2, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(2), endingId: 36, caller: 8,
  });
  assert.equal(seen.opened().markedSeen, false, 'field 2 never re-writes (@0x5397c gate is == 1)');
  const b3 = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  const locked = createRoP4CollectDetailController({
    bank: b3, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(1), endingId: 6, caller: 8,
  });
  assert.equal(locked.opened().markedSeen, false, 'locked (field 0): the open falls through without the write');
  assert.equal(getRoP4EndSwitch(b3, 6), 0, 'locked id stays 0 after opening its detail');
});

/* ---------------- 6. prev/next clamp to the active tab list ----------------- */

test('detail prev/next walk the caller tab list and CLAMP at both ends (@0xab980 MoveCur arms)', () => {
  const bank = syntheticBank(); // e02 [6:1, 18:0, 25:1, 35:0]
  const ctl = createRoP4CollectDetailController({
    bank, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(1), endingId: 6, caller: 8, tab: 1, page: 0,
  });
  assert.equal(ctl.opened().markedSeen, true, 'opening id 6 (field 1) marks it');
  assert.deepEqual(membersOf(1), [6, 18, 25, 35], 'e02 active list = tab members (locked-inclusive, row order)');
  assert.equal(ctl.detailPrev().action, 'detail-refused', 'clamp at the tab head (no wrap, no cross-tab)');
  const head = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(head.prevActive, false, 'comp 11 dead at the head');
  assert.equal(head.nextActive, true);
  assert.equal(head.id, 6);
  const n1 = ctl.detailNext();
  assert.equal(n1.action, 'detail-next');
  assert.equal(n1.id, 18);
  assert.equal(n1.markedSeen, false, 'id 18 locked — nav lands without a write');
  const lockedPlan = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(lockedPlan.texts.body.text, null, 'the walk CAN land on a locked ending (locked page reachable)');
  assert.equal(lockedPlan.texts.header.text, CONTENT.chars[CONTENT.endings[18].category].job);
  const n2 = ctl.detailNext();
  assert.equal(n2.id, 25);
  assert.equal(n2.markedSeen, true, 'id 25 unread — PD_SetInfo @0x5397c marks on nav');
  assert.equal(getRoP4EndSwitch(bank, 25), 2);
  const n3 = ctl.detailNext();
  assert.equal(n3.id, 35);
  assert.equal(n3.markedSeen, false, 'id 35 locked — no write');
  assert.equal(ctl.detailNext().action, 'detail-refused', 'clamp at the tab tail');
  const tail = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(tail.nextActive, false, 'comp 12 dead at the tail');
  assert.equal(tail.prevActive, true);
  const p1 = ctl.detailPrev();
  assert.equal(p1.id, 25);
  assert.equal(p1.markedSeen, false, 'id 25 already seen — no re-write');
  assert.equal(p1.sfx, null, 'no SFX on the walk');
});

/* ---------------- 7. back pops to the gallery, same tab/page ---------------- */

test('back pops ChangeFrame(3,8) to the gallery with the same tab/page; close goes TopState (4,2)', () => {
  const bank = syntheticBank();
  const model = membersModel();
  const gallery = createRoP4GalleryController({ model, endingBank: bank, tab: 1 });
  const snapBefore = gallery.snapshot();
  assert.deepEqual(snapBefore, { tab: 1, page: 0, pageCount: 1 });
  const tap = gallery.tapCell(0); // filtered e02 list [6, 25] (bank {6:1, 25:1}) -> id 6
  assert.equal(tap.id, 6);
  const switched = [];
  const detail = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8,
    tab: tap.detail.tab, page: tap.detail.page,
    changeFrame: (v, s) => switched.push([v, s]),
  });
  detail.detailNext(); // walk to 18 (proves the gallery context, not the walk position, returns)
  const back = detail.detailBack();
  assert.deepEqual([back.action, back.verb, back.sub, back.screen], ['detail-back', 3, 8, 'ColEnd']);
  assert.equal(back.tab, 1, 'same tab returns');
  assert.equal(back.page, 0, 'same page returns');
  assert.equal(back.sfx, null);
  assert.deepEqual(switched.at(-1), [3, 8]);
  assert.deepEqual(gallery.snapshot(), snapBefore, 'the gallery ctl is untouched — its repaint follows the reader');
  const repaint = gallery.plan({ w: 400, h: 240 });
  assert.equal(repaint.cells[0].display.state, 0, 'id 6 marked seen by the open — paints state 0 now');

  const closer = createRoP4CollectDetailController({
    bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: membersOf(1), endingId: 25, caller: 8, changeFrame: (v, s) => switched.push([v, s]),
  });
  const close = closer.detailClose();
  assert.deepEqual([close.action, close.verb, close.sub], ['detail-close', 4, 2], 'comp 15 -> (4,2) @0x542a8');
  assert.deepEqual(switched.at(-1), [4, 2]);
});

/* ---------------- 8. missing records fail closed by name (dim-only zoom) --- */

test('missing picture records (df554_0/df589_0) name the record and paint the dim only', () => {
  for (const [endingId, record] of [[6, 'df554_0'], [18, 'df589_0']]) {
    const bank = syntheticBank();
    setRoP4EndSwitch(bank, endingId, 2); // unlocked, so the art arm runs
    const plan = buildRoP4CollectDetail({
      w: 400, h: 240, endingId, bank,
      tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(1), zoomed: true,
    });
    assert.equal(plan.image.record, record, `LoadGbm(531+${plan.image.tailU16}) @0x540d4`);
    assert.equal(plan.image.compActive, true);
    assert.match(plan.image.pixelsFailClosed, new RegExp(`^${record}: `), 'the record is NAMED with its pixels unstaged');
    const target = blankTarget();
    const receipt = paintRoP4CollectDetail(plan, { target, records: RECORDS }); // no bytes for this record
    assert.equal(receipt.picturePainted, false);
    assert.equal(receipt.paintedPixels, 0, 'no guessed pixels');
    assert.equal(receipt.dimmed, true, 'the decoded 0xbe dim still paints (it is not staged art)');
    assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 0, 'dim-only canvas scores 0');
  }
});

/* ---------------- 9. the full @0x54120 table at the live halves ------------- */

test('tap(x,y,{w,h}) routes nav/paging/prev/next/picture/back/close with NO sfx on any arm', () => {
  for (const display of [{ w: 400, h: 240 }, { w: 800, h: 480 }]) {
    const switched = [];
    const ctl = createRoP4CollectDetailController({
      bank: syntheticBank(), endings: CONTENT.endings, chars: CONTENT.chars,
      list: membersOf(1), endingId: 25, caller: 8, tab: 1, page: 0,
      changeFrame: (v, s) => switched.push([v, s]),
    });
    const plan = ctl.detailPlan(display);
    const at = (comp, dx = 3, dy = 3) => {
      const c = plan.comps.find((k) => k.comp === comp);
      return ctl.tap(c.rect.x + dx, c.rect.y + dy, display);
    };
    assert.deepEqual([at(4).verb, at(4).frame], [5, 4], 'comp 4 -> ProfileBase (5,4) @0x541d8');
    assert.deepEqual([at(5).verb, at(5).frame], [5, 7], 'comp 5 -> Keyword (5,7) @0x541ec');
    assert.deepEqual([at(6).verb, at(6).frame], [5, 8], 'comp 6 -> ColEnd (5,8) @0x54290');
    assert.deepEqual([at(7).verb, at(7).frame], [5, 9], 'comp 7 -> Mission (5,9) @0x542d0');
    assert.equal(at(9).action, 'none', 'comp 9 paging arm @0x541b4 refused by name (UNDECODED walk)');
    assert.equal(at(10).action, 'none', 'comp 10 paging arm @0x541b4 refused by name');
    assert.equal(at(11).action, 'detail-prev', 'comp 11 prev @0x542b8');
    assert.equal(at(12).action, 'detail-next', 'comp 12 next @0x54264');
    assert.equal(at(13).action, 'detail-picture', 'comp 13 picture @0x54208');
    assert.equal(at(14).action, 'detail-zoom-close', 'comp 14 dismisses the zoom (@0x54098)');
    assert.equal(ctl.tap(1, 235, display).action, 'none', 'empty space hits nothing');
    // Every arm above returned sfx: null (collectdetail.md §4: no native SFX).
    for (const comp of [4, 5, 6, 7]) assert.equal(at(comp).sfx, null, `comp ${comp} adds no SFX`);
    assert.equal(plan.comps.find((k) => k.comp === 8).rect, null,
      'comp 8 (04_c_titlbg) is frameless chrome — untappable, inert @0x54200');
    assert.equal(at(15).action, 'detail-close', 'comp 15 close @0x542a8 (ends the session)');
    assert.deepEqual(switched.at(-1), [4, 2]);
  }
  assert.deepEqual([ROP4_COLLECTDETAIL_FRAME.verb, ROP4_COLLECTDETAIL_FRAME.frame], [2, 6]);
  assert.equal(ROP4_COLLECTDETAIL_FRAME.ctor, '0x54e88');
  assert.equal(ROP4_COLLECTDETAIL_FRAME.alloc, 0xe8);
});

/* ---------------- 10. plan-shape invariants + fail-closed names ------------- */

test('plan shape frozen; every unstaged surface named; prerender opaque black', () => {
  const plan = planOf();
  assert.equal(plan.kind, 'rop4-collectdetail');
  assert.equal(plan.uiScene, '6_COLLEC_DTAIL');
  assert.deepEqual(plan.prerender, { fill: 0xff000000, addr: plan.prerender.addr });
  assert.match(plan.prerender.addr, /@0x533a4/);
  assert.deepEqual(plan.back, { comp: 14, verb: 3, sub: 8, via: plan.back.via, artFailClosed: plan.back.artFailClosed });
  assert.match(plan.back.via, /@0x542e4/);
  assert.deepEqual(plan.close.verb, 4);
  assert.deepEqual(plan.close.sub, 2);
  const names = JSON.stringify({
    comps: plan.comps.map((c) => c.artFailClosed),
    chrome: plan.chromeFailClosed.map((c) => `${c.label}:${c.art}`),
    image: plan.image.pixelsFailClosed,
  });
  for (const label of ['04_c_detailbg', '04_c_chain', '04_c_m_pro', '04_c_m_key', '04_c_m_end', '04_c_m_miss',
    '04_c_titlbg', '04_c_nextp', '04_c_prep', '04_c_tnextp', '04_c_tprep', '04_c_pic', '04_c_back',
    '00_c_close', '04_c_prep02', '04_c_prep03', 'tag_GbmData_for_UI', 'df619_0']) {
    assert.ok(names.includes(label), `${label} named in the fail-closed set`);
  }
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.texts.title) && Object.isFrozen(plan.image), 'plans are frozen values');
  assert.throws(() => buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 0, bank: syntheticBank(),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(1),
  }), /not in the caller tab list/, 'ending outside the list fails closed (no cross-tab)');
  assert.throws(() => buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 40, bank: syntheticBank(),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: [40],
  }), /outside 0\.\.39/, 'id guard @0x92f84');
  assert.throws(() => paintRoP4CollectDetail(planOf(), {}), /target/, 'no target -> fail closed');
});
});

// --- tests/rop4-collection.test.js ---
await __suiteDescribe("rop4-collection", async () => {
/** RoP4 collection hub model — tab rule + unlock states against real data.
 *
 *  No browser, no images: asserts on ids, tab membership, unlock bits, counts.
 *  Ground: src/render/rop4/collection.js (address per rule). Real data:
 *  public/assets4/content.json (read-only) + tests/fixtures/rop4-collection/.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-collection');
const BANKS = JSON.parse(fs.readFileSync(path.join(FIX, 'banks.json'), 'utf8'));
const MEMBERS = JSON.parse(fs.readFileSync(path.join(FIX, 'membership.json'), 'utf8'));

const endings = CONTENT.endings;

test('served catalog carries all 40 endings with the tab-source field', () => {
  assert.equal(endings.length, 40);
  assert.equal(ROP4_ENDING_TOTAL, 40);
  assert.equal(ROP4_TAB_SOURCE, 'type');
  const ids = endings.map((r) => r.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [...Array(40).keys()]);
});

test('ending-0 disagreement pinned: category 2 is NOT the tab, type 0 is', () => {
  const zero = endings.find((r) => r.id === 0);
  assert.equal(zero.category, 2); // catalog byte 1 (runtime +1): never tabs
  assert.equal(zero.type, 0); // catalog byte 0 (runtime +0): the gallery arm
  assert.equal(tabForCat(zero.type), 0);
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.full });
  assert.equal(model.entries[0].tab, 0);
  assert.ok(model.tabs[0].members.includes(0));
  assert.ok(!model.tabs[1].members.includes(0) && !model.tabs[2].members.includes(0));
});

test('all 40 endings tabbed: 32/4/4/40 with real membership', () => {
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.empty });
  assert.deepEqual(model.tabs.map((t) => [t.id, t.total]), [
    ['e01', 32], ['e02', 4], ['e03', 4], ['tep_all', 40],
  ]);
  assert.deepEqual([...model.tabs[0].members], MEMBERS.e01);
  assert.deepEqual([...model.tabs[1].members], MEMBERS.e02);
  assert.deepEqual([...model.tabs[2].members], MEMBERS.e03);
  assert.deepEqual([...model.tabs[3].members], MEMBERS.tep_all);
  assert.deepEqual([...model.tabs[1].members], [6, 18, 25, 35]);
  assert.deepEqual([...model.tabs[2].members], [36, 37, 38, 39]);
});

test('bank is 2-bit MSB: slot positions per the native table', () => {
  // coverage table: id0 +0x100 shift6, id3 shift0, id4 +0x101 shift6.
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  assert.equal(ROP4_ENDING_BANK_BYTES, 11);
  bank[0] = 0x40; // id0 = value 1 at shift 6
  assert.equal(getRoP4EndSwitch(bank, 0), 1);
  assert.equal(getRoP4EndSwitch(bank, 1), 0);
  bank[0] = 0x01; // id3 = value 1 at shift 0
  assert.equal(getRoP4EndSwitch(bank, 3), 1);
  assert.equal(getRoP4EndSwitch(bank, 0), 0);
  bank[1] = 0x40; // id4 = value 1 at next byte shift 6
  assert.equal(getRoP4EndSwitch(bank, 4), 1);
  assert.throws(() => getRoP4EndSwitch(bank, 40), /outside 0\.\.39/);
});

test('unlock state 1 (nothing): all locked, titles withheld, none cleared', () => {
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.empty });
  assert.equal(model.summary.unlocked, 0);
  assert.equal(model.summary.locked, 40);
  assert.equal(model.summary.cleared, false);
  assert.equal(model.summary.mission22, false);
  for (const tab of model.tabs) assert.equal(tab.unlocked, 0);
  for (const entry of model.entries) {
    assert.equal(entry.unlocked, false);
    assert.equal(entry.lockedDisplay.showsTitle, false);
    assert.equal(entry.lockedDisplay.title, null);
    assert.equal(entry.lockedDisplay.dsc, null);
  }
});

test('unlock state 2 (partial bank: ids 0, 6, 36): per-tab counts, locked stay hidden', () => {
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.partial });
  assert.equal(model.summary.unlocked, 3);
  assert.equal(model.summary.cleared, false);
  assert.deepEqual(model.tabs.map((t) => t.unlocked), [1, 1, 1, 3]);
  assert.equal(model.entries[0].unlocked, true); // e01 death, the disputed id
  assert.equal(model.entries[6].unlocked, true); // e02 clear
  assert.equal(model.entries[36].unlocked, true); // e03 special (192E side byte)
  assert.equal(model.entries[1].unlocked, false);
  assert.equal(model.entries[0].lockedDisplay.showsTitle, true);
  assert.equal(model.entries[0].lockedDisplay.title, model.entries[0].title);
  assert.equal(model.entries[1].lockedDisplay.title, null);
  assert.equal(model.summary.flag192E, null); // bank-external: never derived
});

test('unlock state 3 (all forty incl. mission-22 stamp): cleared, mission22, everything shown', () => {
  const model = buildRoP4CollectionModel({
    endings, endingBank: BANKS.full, flag192E: 1, mission22: 1,
  });
  assert.equal(model.summary.unlocked, 40);
  assert.equal(model.summary.locked, 0);
  assert.equal(model.summary.cleared, true); // all-40 loop @0x93000
  assert.equal(model.summary.mission22, 1); // SetMissionSwitch(22,1) @0x92a48
  assert.equal(model.summary.flag192E, 1); // id-36 stamp gd+0x192E, passed through
  assert.deepEqual(model.tabs.map((t) => t.unlocked), [32, 4, 4, 40]);
  for (const entry of model.entries) {
    assert.equal(entry.unlocked, true);
    assert.equal(entry.lockedDisplay.title, entry.title);
  }
});

test('fail closed: bad catalog, bad bank, unknown cat', () => {
  assert.throws(
    () => buildRoP4CollectionModel({ endings: endings.slice(0, 39), endingBank: BANKS.full }),
    /exactly 40/,
  );
  assert.throws(
    () => buildRoP4CollectionModel({ endings, endingBank: new Array(5).fill(0) }),
    /11-byte/,
  );
  assert.throws(() => tabForCat(9), /no gallery arm/);
  const bad = endings.map((r) => ({ ...r }));
  bad[5] = { ...bad[5], type: 9 };
  assert.throws(() => buildRoP4CollectionModel({ endings: bad, endingBank: BANKS.full }), /no gallery arm/);
});

test('tab constants match the native tab order (e01/e02/e03/tep_all)', () => {
  assert.deepEqual(ROP4_GALLERY_TABS.map((t) => [t.index, t.id]), [
    [0, 'e01'], [1, 'e02'], [2, 'e03'], [3, 'tep_all'],
  ]);
});
});

// --- tests/rop4-coverage.test.js ---
await __suiteDescribe("rop4-coverage", async () => {
/** RoP4 coverage census: what is actually left, ranked by blocking power.
 *
 * Owns: this file + tests/fixtures/rop4-coverage/. Reads (never writes):
 * src/game/rop4/*, tests/fixtures/rop4-scenario, rop4-graph, rop4-entry-edges.
 * No browser. No src/ writes.
 *
 * Method: every function op (121) and cond code (19) carries its native case
 * address (frozen from the onFunction/onCondition jump tables), operand width,
 * total corpus sites, and reachable-path blocking (sites/chunks/banks inside
 * the closure.json 60-scene/95-bank candidate set, guards ignored). The
 * deliverable is the ranking of unimplemented ops by reachable chunks.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));

const byOp = new Map(FIX.ops.map((o) => [o.op, o]));

test('rop4 coverage: 121 ops / 19 conds, 106 implemented / 15 fail-closed', () => {
  assert.equal(FIX.ops.length, 121);
  assert.equal(FIX.conds.length, 19);
  const run = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op);
  assert.equal(run.length, 106);
  assert.equal(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed').length, 15);
  assert.deepEqual([...run].sort((a, b) => a - b), FIX.implementedOps);
  for (const o of FIX.ops) {
    assert.equal(o.impl, ROP4_FUNCTION_ROUTES[o.op].route === 'run', `op ${o.op} impl flag`);
    assert.equal(o.case, `0x${ROP4_FUNCTION_ROUTES[o.op].addr.toString(16)}`, `op ${o.op} case`);
    assert.equal(o.width, FUNCTION_WIDTHS_ROP4[o.op], `op ${o.op} width`);
  }
  assert.deepEqual(FIX.implementedConds, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 18]);
  for (const c of FIX.conds) assert.equal(c.width, CONDITION_WIDTHS_ROP4[c.code]);
});

test('rop4 coverage: live byte-scan reproduces every total site count', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  const live = new Array(121).fill(0);
  const banks = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  assert.equal(scenario.byScene.size, 172);
  assert.equal(scenario.bySystem.size, 139);
  for (const rec of banks) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        assert.ok(op <= 120, `op byte ${op} in bank ${rec.id} F${c.id}`);
        live[op] += 1;
        i += W[op];
      }
    }
  }
  for (const o of FIX.ops) assert.equal(live[o.op], o.sites, `op ${o.op} total sites`);
  assert.equal(live.reduce((a, b) => a + b, 0), FIX.totals.funcSites);
});

test('rop4 coverage: census scope is the dispatch fixpoint (134 scenes / 95 banks)', () => {
  // The one-round entry-edges closure stands as the base: 60 scenes, 95
  // banks, 14 ending scenes hit (its own file, untouched here).
  assert.equal(closure.sceneCount, 60);
  assert.equal(closure.bankCount, 95);
  assert.equal(closure.endingHitCount, 14);
  assert.equal(closure.endingTotal, 35);
  // The census reach columns + ranking are computed over the fixpoint with
  // dispatch edges folded in (reach2.json restated set: 134 scenes, same 95
  // banks, 29 ending scenes) — every per-op reach bank below is a member.
  const reach2 = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
  assert.equal(reach2.restated.sceneCount, 134);
  assert.equal(reach2.restated.bankCount, 95);
  assert.equal(reach2.restated.endingsHitCount, 29);
  const reach = new Set([...reach2.restated.scenes, ...closure.banks]);
  const op50banks = new Set(byOp.get(50).reachBankList);
  for (const b of op50banks) assert.ok(reach.has(b), `op50 reach bank ${b} in fixpoint`);
  assert.equal(byOp.get(50).reachChunks, 685);
});

test('rop4 coverage: top-ten remaining ops by marginal drain (fixpoint chunks)', () => {
  // Ranking is marginal-drain order from the merged 106-op set (drain, not
  // appearances); reachChunks kept as columns. The landed head (81/45/103/
  // 6/50/… plus lastmile's 115/120/18/20/64, plus 88/92, plus greedy2's
  // 113/114/38/47/15/27/34, plus wall371922's 19/22/37, plus battle86's
  // 25/59/60, plus entryhalts' 49/94/102, plus switch116117's 116/117, plus
  // op44/op21, plus lastops' 46/40, plus blind82/costume24/frame23, plus
  // creditstaff's 43 and screen95's 95 here, plus tail65's 65, plus
  // tail131329's 13/29 here)
  // prices zero marginally now and is absent from the list.
  assert.deepEqual(FIX.ranking.slice(0, 10), [8, 30, 31, 32, 62, 70, 83, 84, 85, 86]);
  const expect = {
    19: [223, 169, 41], 22: [5, 3, 3], 37: [119, 111, 59],
    38: [125, 105, 105], 114: [267, 220, 187], 47: [246, 221, 195],
    113: [295, 271, 271], 15: [99, 89, 89], 27: [51, 49, 49],
    116: [75, 57, 39], 34: [31, 29, 29], 120: [300, 242, 106], 92: [42, 41, 38],
  };
  for (const [op, [sites, reachSites, reachChunks]] of Object.entries(expect)) {
    const o = byOp.get(Number(op));
    assert.equal(o.sites, sites, `op ${op} sites`);
    assert.equal(o.reachSites, reachSites, `op ${op} reachSites`);
    assert.equal(o.reachChunks, reachChunks, `op ${op} reachChunks`);
  }
  // Ranking is sorted descending by marginal drain (ties -> lower op).
  const drains = new Map(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8')).marginal.map((m) => [m.op, m.drain]));
  const ordered = FIX.ranking.map((op) => drains.get(op));
  assert.deepEqual([...ordered].sort((a, b) => b - a), ordered);
});

test('rop4 coverage: zero-site ops and conds (native-shape-only, no regression data)', () => {
  const zeroOps = FIX.ops.filter((o) => o.sites === 0).map((o) => o.op);
  assert.deepEqual(zeroOps, [8, 9, 11, 14, 30, 31, 32, 53, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  const zeroUnimpl = zeroOps.filter((op) => !byOp.get(op).impl);
  assert.deepEqual(zeroUnimpl, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  const zeroConds = FIX.conds.filter((c) => c.sites === 0).map((c) => c.code);
  assert.deepEqual(zeroConds, [1, 12, 13, 16, 17]);
});

test('rop4 coverage: conds 7/8 are implemented with corpus sites; 8 is the heavy one', () => {
  const c7 = FIX.conds[7];
  const c8 = FIX.conds[8];
  assert.equal(c7.impl, true);
  assert.equal(c8.impl, true);
  assert.equal(c7.sites, 19);
  assert.equal(c7.reachSites, 18);
  assert.equal(c8.sites, 141);
  assert.equal(c8.reachSites, 132);
});

test('rop4 coverage: guards on reachable placement/entry edges are all implemented conds', () => {
  // graph.json edges (placement + entry) from reachable scenes that are guarded.
  assert.deepEqual(
    Object.keys(FIX.guardsOnReachableEdges).map(Number).sort((a, b) => a - b),
    [0, 2, 3, 5, 6, 14],
  );
  for (const code of [0, 2, 3, 5, 6, 14]) {
    assert.ok(FIX.implementedConds.includes(code), `guard cond ${code} implemented`);
  }
  assert.equal(FIX.guardsOnReachableEdges[3].rows, 176);
  assert.equal(FIX.guardsOnReachableEdges[2].rows, 154);
});

test('rop4 coverage: headline fractions', () => {
  const implSites = FIX.ops.filter((o) => o.impl).reduce((a, o) => a + o.sites, 0);
  assert.equal(FIX.totals.funcSites, 53820);
  assert.ok(Math.abs(implSites / FIX.totals.funcSites - 0.9995) < 0.001);
  const implCond = FIX.conds.filter((c) => c.impl).reduce((a, c) => a + c.sites, 0);
  assert.equal(implCond, FIX.totals.condSites);
});
});

// --- tests/rop4-credits-source.test.js ---
await __suiteDescribe("rop4-credits-source", async () => {
/** Pack-4 credits text source: t_ko multi-text chunk 4, string 235.
 *
 * Sibling file `tests/credits-ending-faithful.test.js` (READ-ONLY here) pins
 * op43's sites, the Load/Draw/Key/Free ADDRESSES, the MovieSkip release arm
 * and the ending-35 pairing. EVERY assertion below is NEW: the roll's text
 * SOURCE (record id + chunk + string id + byte range + content), the Load
 * immediates with branch targets, the Free chunk-4 unload, the Draw
 * scroll/counter/threshold mechanics with formulas, the KeyStaff copy
 * semantics (held-vs-tap), the PC+8 table verification from raw words, the
 * df348 negative (scene-bank roll is NOT this roll's source), and the
 * t_en-empty fact. No assertion ports a sibling pack's constants; geometry
 * words are pinned by ADDRESS and read live, never baked.
 *
 * Native ground (all `libroomofprey4.arm32`; code words pinned in
 * `tests/fixtures/rop4-credits-source/native-words.json`, record bytes in
 * `t_ko.bin` / `t_en.bin` / `df1595.bin`):
 * - op43 case @0x8b65c: StopSkip @0x7e72c, LoadStaff @0x83630, yield skip flag.
 * - LoadStaff @0x83630: `mov r0,#4 @0x83654` + `bl UM_LoadMultiTextChunk
 *   @0x83658` (= SDKUtils::loadStringsChunk @0x77ee4), then `mov r0,#0xeb
 *   @0x83660` + `bl SDKUtils::getString @0x83664` (string id 235).
 * - Chunk files are VFS `t_en`/`t_ko` (idx 2204/2205); header/index record is
 *   `df1595_0` (idx 661, 80 B) via UM_InitMultiText @0xd2a84
 *   (UM_LoadRes(0x63b=1595) + loadTextHeader @0x779d4).
 * - String 235 = t_ko block@9980 (table 0000/0876): text@9984..12150,
 *   2166 B / 1083 chars, `$Staff&;;;;{Game Design&;...Official Fansite;;;;;`.
 * - DrawStaff @0x81e2c: scrollY(+0x77e) -= step(+0x780) per frame; step is 3
 *   (Load @0x83670) or 15 (KeyStaff @0x7e720 copies +0x782->+0x780; Draw
 *   demotes to +0x781 whenever current != 15, so fast persists only while
 *   re-asserted = HELD 0x40000, tap = at most one fast frame).
 * - Counter +0x786 += 1 per Draw on BOTH paths (fast @0x81ed8-81ee0;
 *   normal @0x8206c-82090 adds sdiv(step,3)=sdiv(3,3)); threshold +0x784 =
 *   sdiv(16*L + M8 - 5, 3) (@0x836c4-836f4; M8 = [metrics+8] u16 read live,
 *   L = EFont::GetLineCount @0x7c464 with wrap width [metrics+6]).
 * - Completion (counter >= threshold @0x82044-82050) tail-calls FreeStaff
 *   @0x7ff90 (b @0x82068): clears +0x77c (TickMovie-43 @0x870b0 release) and
 *   unloads chunk 4 (`mov r0,#4 @0x7ffb8` + `b UM_FreeMultiTextChunk @0x7ffc8`).
 * - Skip: MovieSkip slot 43 @0x86824 -> @0x86968 (`mov r0,#1; pop {r4,pc}`:
 *   instant release, stores nothing, no advance, no clear). Key is 0x40000
 *   (skip-button synth @0x8669c, KeyReleased @0x861f0 arm @0x86338).
 * - Dispatch PC+8: onFunction cmp @0x8ae08 / addls @0x8ae0c, base 0x8ae14;
 *   DEFAULT in addls+4 @0x8ae10 -> 0x8b000 (NOT case 0); case 43 @0x8aec0 ->
 *   0x8b65c. TickMovie slot 43 -> @0x870b0.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const fixDir = path.join(here, 'fixtures', 'rop4-credits-source');
const words = JSON.parse(fs.readFileSync(path.join(fixDir, 'native-words.json'), 'utf8'));
const w = (addr) => {
  const v = words[addr];
  assert.ok(v !== undefined, `native-words.json pins ${addr}`);
  return parseInt(v, 16) >>> 0;
};
/** ARM branch target: slot + 8 + sign-extended (imm24 << 2). */
function branchTarget(slotHex, word) {
  const slot = parseInt(slotHex, 16) >>> 0;
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (slot + 8 + imm) >>> 0;
}
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

/* ---------------- records: t_ko / t_en / df1595_0 ---------------- */

test('rop4 credits source record is VFS t_ko (idx 2205), header df1595_0 (idx 661)', () => {
  const ko = fs.readFileSync(path.join(fixDir, 't_ko.bin'));
  const en = fs.readFileSync(path.join(fixDir, 't_en.bin'));
  const hdr = fs.readFileSync(path.join(fixDir, 'df1595.bin'));
  assert.equal(ko.length, 22578);
  assert.equal(en.length, 876);
  assert.equal(hdr.length, 80);
  assert.equal(sha256(ko), 'fc62749ba96c3ebd3678b56d8da3d126a2d2d03624f9740de9ea25010eee2c72');
  assert.equal(sha256(en), '67a95ceeff4f7faa9666a29112038aced7c95cf5ffc2e13b54747beec265acf4');
  assert.equal(sha256(hdr), '12d7e01459f70891d7891f2460e0daacfa666e11cd85d7ab42194fb692eb4a30');
  // Record ids: djb2 (MIDASKernelManager::hash @0x6840c) of the VFS names.
  assert.equal(resourceHash('t_ko'), 0x7c9e4dd2);
  assert.equal(resourceHash('t_en'), 0x7c9e4d0b);
  assert.equal(resourceHash('df1595_0'), 0xe74aafd2);
});

test('rop4 credits header df1595_0: 2 languages (en/ko), 9/9 counts, lang0 path', () => {
  const hdr = fs.readFileSync(path.join(fixDir, 'df1595.bin'));
  assert.equal(hdr[1], 0x00); // [SDK+0x3c] language selector: 0 -> first filename path
  assert.equal(hdr[7], 0x02); // [SDK+0x49] language count
  assert.equal(hdr[8] + 1, 9); // [SDK+0x3e] count B
  assert.equal(hdr[9] + 1, 9); // [SDK+0x3d] count C
  assert.equal(Buffer.from(hdr.slice(10, 15)).toString('ascii'), 'en   ');
  assert.equal(Buffer.from(hdr.slice(17, 22)).toString('ascii'), 'ko   ');
});

/* ---------------- Load: chunk 4 + string 235 ---------------- */

test('rop4 LoadStaff arms chunk 4 then fetches string 0xeb=235 (words @0x83654-0x83664)', () => {
  assert.equal(w('0x83654'), 0xe3a00004); // mov r0,#4
  assert.equal(branchTarget('0x83658', w('0x83658')), 0xd2a64); // bl UM_LoadMultiTextChunk (veneer)
  assert.equal(w('0xd2a64'), 0xeafe951e); // veneer: b loadStringsChunk
  assert.equal(branchTarget('0xd2a64', w('0xd2a64')), 0x77ee4); // -> SDKUtils::loadStringsChunk
  assert.equal(w('0x83660'), 0xe3a000eb); // mov r0,#0xeb (235)
  assert.equal(branchTarget('0x83664', w('0x83664')), 0x77748); // bl getString
  assert.equal(w('0x83650'), 0xe5c4377c); // strb r3,[r4,#0x77c] (staffBusy := 1)
  assert.equal(w('0x8366c'), 0xe3a03003); // mov r3,#3
  assert.equal(w('0x83670'), 0xe5c43780); // strb r3,[r4,#0x780] (step := 3)
  assert.equal(w('0x83678'), 0xe3a0200f); // mov r2,#0xf
  assert.equal(w('0x83680'), 0xe5c42782); // strb r2,[r4,#0x782] (maxStep := 15)
});

test('rop4 op43 case @0x8b65c: StopSkip, LoadStaff, yield skip flag (words)', () => {
  assert.equal(w('0x8b65c'), 0xe1a00004); // mov r0,r4
  assert.equal(branchTarget('0x8b660', w('0x8b660')), 0x7e72c); // bl StopSkip
  assert.equal(branchTarget('0x8b668', w('0x8b668')), 0x83630); // bl LoadStaff
  assert.equal(w('0x8b66c'), 0xe5d457c5); // ldrb r5,[r4,#0x7c5] (yield skip flag)
});

test('rop4 FreeStaff unloads chunk 4 and clears the hold (words @0x7ffb8-0x7ffc8)', () => {
  assert.equal(w('0x7ffb8'), 0xe3a00004); // mov r0,#4
  assert.equal(branchTarget('0x7ffc8', w('0x7ffc8')), 0xd2a60); // b UM_FreeMultiTextChunk
  assert.equal(w('0x7ffbc'), 0xe5c4377c); // strb r3,[r4,#0x77c] (staffBusy := 0)
  assert.equal(w('0x7ffc0'), 0xe5843778); // str r3,[r4,#0x778] (string ptr := 0)
});

/* ---------------- the roll: t_ko string 235 ---------------- */

test('rop4 roll is t_ko global string 235: block@9980, 2166 B, $Staff& head', () => {
  const ko = new Uint8Array(fs.readFileSync(path.join(fixDir, 't_ko.bin')));
  const d = decodeTextBank(ko, { name: 't_ko', encoding: 'utf16be' });
  assert.equal(d.blocks.length, 8);
  assert.deepEqual(d.blocks.map((b) => b.count), [21, 54, 160, 1, 23, 54, 8, 76]);
  const base = d.blocks.slice(0, 3).reduce((n, b) => n + b.count, 0);
  assert.equal(base, 235); // the lone-string block opens exactly at flat index 235
  const roll = d.blocks[3];
  assert.equal(roll.offset, 9980);
  assert.equal(roll.count, 1);
  assert.deepEqual(Array.from(ko.slice(9980, 9984)), [0x00, 0x00, 0x08, 0x76]); // offs [0, 0x876]
  assert.equal(roll.textOffset, 9984);
  assert.equal(roll.textLength, 0x876); // 2166 B
  assert.equal(roll.end, 12150); // next block starts exactly here
  const s = d.strings[235];
  assert.equal(s.length, 1083);
  assert.ok(s.startsWith('$Staff&;;;;{Game Design&;'), 'roll head');
  assert.ok(s.endsWith('Official Fansite;;;;;'), 'roll tail');
  assert.equal([...s].filter((c) => c === ';').length, 192); // 193 ;-rows incl. blanks
  assert.equal([...s].filter((c) => c === '{').length, 34);
  assert.equal([...s].filter((c) => c === '&').length, 35);
  assert.equal(
    Buffer.from(ko.slice(9984, 9984 + 16)).toString('hex'),
    '0024005300740061006600660026003b',
  ); // `$Staff&;` UTF-16BE
});

test('rop4 NEGATIVE: t_en string 235 is empty; df348 scene-bank roll is NOT this source', () => {
  const en = new Uint8Array(fs.readFileSync(path.join(fixDir, 't_en.bin')));
  const d = decodeTextBank(en, { name: 't_en', encoding: 'ascii' });
  assert.equal(d.stringCount, 237);
  assert.equal(d.strings[235], ''); // English-locale roll draws empty, still parks
  const bundle = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets4', 'textbanks.json'), 'utf8'));
  const b348 = bundle.banks.find((b) => b.id === 348);
  assert.equal(b348.family, 'staff-roll');
  assert.equal(b348.strings.count, 11); // 11 short pipe-led rows, a scene-bank text...
  assert.ok(b348.strings.entries.every((e) => e.text.startsWith('|')));
  const ko = fs.readFileSync(path.join(fixDir, 't_ko.bin'));
  const rollBytes = ko.slice(9984, 9984 + 2166);
  for (const e of b348.strings.entries) {
    assert.ok(!rollBytes.includes(Buffer.from(e.hex, 'hex')), `df348 row bytes absent from the roll: ${e.text.slice(0, 20)}`);
  }
});

/* ---------------- Draw: scroll, counter, threshold ---------------- */

test('rop4 Draw scrolls scrollY -= step and counts +1/frame on the NORMAL path (words; the fast path counts +5, see tests/rop4-parity-saves-credits.test.js)', () => {
  assert.equal(w('0x81ea0'), 0xe5d82780); // ldrb r2,[r8,#0x780] (step)
  assert.equal(w('0x81eb0'), 0xe5d81782); // ldrb r1,[r8,#0x782] (maxStep 15)
  assert.equal(w('0x81ea8'), 0xe198a0b3); // ldrh sl,[r8,#0x77e] (scrollY)
  assert.equal(w('0x81eb4'), 0xe04aac42); // sub sl,sl,r2,asr#24 (scrollY -= step)
  assert.equal(w('0x81ec8'), 0xe188a0b3); // strh sl,[r8,#0x77e]
  assert.equal(w('0x81ed8'), 0xe19820b3); // (normal) ldrh r2,[r8,#0x786]
  assert.equal(w('0x81edc'), 0xe2822001); // (normal) add r2,r2,#1
  assert.equal(w('0x81ee0'), 0xe18820b3); // (normal) strh r2,[r8,#0x786]
  // Completion: counter(+0x786) vs threshold(+0x784), bge tails to FreeStaff.
  assert.equal(w('0x82044'), 0xe19820f2); // ldrsh r2,[r8,#0x786]
  assert.equal(w('0x82048'), 0xe19830f3); // ldrsh r3,[r8,#0x784]
  assert.equal(w('0x8204c'), 0xe1520003); // cmp r2,r3
  assert.equal(w('0x82050'), 0xaa000001); // bge +1 (to the FreeStaff tail)
  assert.equal(branchTarget('0x82068', w('0x82068')), 0x7ff90); // b FreeStaff
  assert.equal(w('0x870b0'), 0xe5d4377c); // TickMovie-43: ldrb r3,[r4,#0x77c] hold poll
});

test('rop4 threshold formula is sdiv(16L + M8 - 5, 3): immediates 11 and x5 pinned', () => {
  assert.equal(w('0x836d8'), 0xe3a0000b); // mov r0,#0xb (11)
  assert.equal(w('0x836dc'), 0xe0202093); // mla r0,r3,r0,r2 (11*L + M8)
  assert.equal(w('0x836e4'), 0xe2433001); // sub r3,r3,#1 (L-1)
  assert.equal(w('0x836e8'), 0xe0833103); // add r3,r3,r3,lsl#2 (5*(L-1))
  assert.equal(w('0x836d0'), 0xe1d320f8); // ldrsh r2,[r3,#8] (M8 read live)
  assert.equal(branchTarget('0x836f4', w('0x836f4')), 0xe09dc); // bl __divsi3
  assert.equal(w('0x83708'), 0xe18400b2); // strh r0,[r4,#0x784] (threshold)
  const sdiv = (a, b) => (a / b) | 0; // __divsi3 truncates like ARM sdiv here
  const thresholdFormula = (L, M8) => sdiv(16 * L + M8 - 5, 3);
  // Parametric pin (pack-3 precedent): values are inputs, never baked.
  assert.equal(thresholdFormula(40, 400), 345);
  assert.equal(thresholdFormula(103, 400), 681); // same shape as the sibling roll
  assert.equal(thresholdFormula(193, 400), 1161); // 193 ;-rows if GetLineCount wraps nothing
});

test('rop4 Draw band loop is 4 IMMEDIATE passes (0xa5,0x7d,0x55,0x2d; exit at 5)', () => {
  assert.equal(w('0x81f64'), 0xe3e02003); // mvn r2,#3 (band-scale seed -4)
  assert.equal(w('0x81f68'), 0xe3a040a5); // mov r4,#0xa5 (165)
  assert.equal(w('0x82014'), 0xe2444028); // sub r4,r4,#0x28 (40)
  assert.equal(w('0x82028'), 0xe3540005); // cmp r4,#5
  assert.equal(w('0x82030'), 0x1affffd3); // bne (loop while r4 != 5)
  assert.equal(w('0x820a0'), 0x88888889); // Draw /15 magic (sdiv15 of [metrics+8])
});

/* ---------------- Key + skip ---------------- */

test('rop4 KeyStaff copies maxStep->step (fast only while re-asserted: HELD 0x40000)', () => {
  assert.equal(w('0x7e720'), 0xe5d03782); // ldrb r3,[r0,#0x782] (15)
  assert.equal(w('0x7e724'), 0xe5c03780); // strb r3,[r0,#0x780] (step := 15)
  // Draw demotes (step := +0x781 = 3) on every frame current != max, so the
  // fast step survives only while KeyStaff re-fires each frame: a tap is at
  // most one 15px frame, a HELD key fast-forwards (dialogue @0x83e40 shape).
  assert.equal(w('0x8206c'), 0xe5d83781); // ldrb r3,[r8,#0x781]
  assert.equal(w('0x8207c'), 0xe5c83780); // strb r3,[r8,#0x780]
});
test('rop4 skip is MovieSkip slot43 -> @0x86968 instant release (words; PC+8 table; UNREACHABLE while the roll runs: KeyReleased @0x862ac diverts to KeyStaff)', () => {
  assert.equal(w('0x8ae08'), 0xe3560078); // cmp r6,#0x78
  assert.equal(w('0x8ae0c'), 0x908ff106); // addls pc,pc,r6,lsl#2 (base = PC+8)
  assert.equal(branchTarget('0x8ae10', w('0x8ae10')), 0x8b000); // addls+4 = DEFAULT, not case 0
  assert.equal(branchTarget('0x8ae14', w('0x8ae14')), 0x8b5d8); // case 0
  assert.equal(branchTarget('0x8aec0', w('0x8aec0')), 0x8b65c); // case 43 (0x8ae14+43*4)
  assert.equal(branchTarget('0x86824', w('0x86824')), 0x86968); // MovieSkip slot 43
  assert.equal(w('0x86968'), 0xe3a00001); // mov r0,#1 (release; stores nothing)
  assert.equal(w('0x8696c'), 0xe8bd8010); // pop {r4,pc}
  assert.equal(w('0x8697c'), 0xe3a00000); // neighbour refuse arm returns 0 (contrast)
  assert.equal(branchTarget('0x86ba8', w('0x86ba8')), 0x870b0); // TickMovie-43 hold (table @0x86afc+43*4)
  assert.equal(w('0x8209c'), 0x328); // Draw metrics offset 808 (same GOT struct as Load)
});

/* ---------------- buildability ---------------- */

test('rop4 credits BUILDABLE: source + mechanics pinned; geometry stays live-read', () => {
  // Text: t_ko idx2205 string235 bytes 9984..12150 (pinned above). Mechanics:
  // y0=[metrics+8] (Load @0x83690 strh +0x77e), threshold sdiv(16L+M8-5,3),
  // scroll -= step, counter += 1, completion -> FreeStaff, skip = release.
  // LIVE-READ obligations (read at runtime, never baked):
  const liveReads = [
    '[metrics+8] u16 @Load+0x836d0/Draw (y0 + threshold term; 400 on this device)',
    '[metrics+6] s16 @Load+0x836b8 (GetLineCount wrap width -> L)',
    '[metrics+2/4] s16 @Draw (centering terms for DrawSDKString/bands)',
    'DrawFillRectAlphaRGB band-rect args (4-pass loop shape pinned, pixel rects not)',
  ];
  assert.equal(liveReads.length, 4);
  // df348 (scene-bank staff-roll, 11 rows) is NOT consumed by LoadStaff:
  // no df-asset id appears in LoadStaff (only chunk id 4 + string id 235).
  const loadImms = [w('0x83654'), w('0x83660')].map((v) => v.toString(16)).join(',');
  assert.ok(!loadImms.includes('348'));
});
});

// --- tests/rop4-dialogue.test.js ---
await __suiteDescribe("rop4-dialogue", async () => {
/** GAME-PACK 4 (RoP4) dialogue + select-box layout tests (P6: text box + choice bars).
 *
 *  What this proves, all from the RoP4 guest (never ported from RoP1/2/3):
 *  - line rule: `;` breaks the laid-out line (GetByteLenPrintable @0x7c2dc,
 *    DrawSDKString @0x7cd78 -> newline @0x7d048). Empty lines are kept: the
 *    native line counter counts them.
 *  - page rule: backtick splits pages (IsPauseChar @0x7bcec; DrawSDKString
 *    consumes it zero-width @0x7c97c — the sole time-stop in the draw path;
 *    staged tap reveal KeyPressedInTextBox @0x85874 via SetCurLineLength
 *    @0x848c4). Corpus proof: 1,839/16,698 chunks carry >=1 pause
 *    (B 1,355 + C 484); 1,837 lay out to >=2 content pages — the only two
 *    pause-carrying single-page chunks are df202 e4 and df271 e4 (trailing
 *    `` `& `` color tail, no text after the pause); 65 chunks lay out to
 *    >=3 pages. Tap-vs-timed wait mechanics stay UNKNOWN (markup.js).
 *  - metrics: wide glyphs advance 10 (GetRealHanWidth @0x7bd2c), U+0020
 *    advances 3 and other non-ASCII-latin advances 7 (GetRealEngWidth
 *    @0x7bf9c); ASCII U+0021..U+007E advances are UNKNOWN (getSubStringSize
 *    @0x7833c, cell assignment UNKNOWN per mxfont.js) and surface as
 *    widthUnknown, never a guessed number. Line height, box rect, bar
 *    rects/order, native cursor init, FColor/BColor roles are named
 *    UNKNOWNs (DrawSelect @0x85f54 / DrawTextFrame @0x83e40 immediates
 *    unaudited).
 *  - select layout: 104/106 draw three bars, 105/107 two (SetSelMenu
 *    @0xab65c sb/maxsel; DrawSelect @0x85f54 draws sb bars); 106/107 carry
 *    a question box (SetSelect @0x874e4 bls @0x876d8 SetTextBox tail);
 *    cursor rejects >= barCount (SetCurSel @0xab6fc); timer byte unsigned
 *    seconds, 0 = untimed, expiry commits nothing (DrawSTimer @0x85a3c).
 *  - six real chunks spanning both bands (fixture
 *    tests/fixtures/rop4-dialogue/chunks.json, hex pinned against
 *    tests/fixtures/rop4-scenario/scenario.json): Korean line df173 e2,
 *    Korean pause line df173 e6, multi-page tutorial df172 e2 (3 pages),
 *    C-band pause df350 e6, C-band header df348 e0, and an op107 select
 *    group with question box (scene-53 strings 213/214/215).
 *
 *  Owns ONLY this file + tests/fixtures/rop4-dialogue/. Reads scenario +
 *  markup fixtures and src/render/rop4/{markup,dialogue}.js. Never renders
 *  pixels, never opens images: asserts on segment lists, line breaks, page
 *  boundaries, bar positions and counts only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-dialogue', 'chunks.json');

const CP949 = new TextDecoder('euc-kr', { fatal: true });

function loadCorpus() {
  const d = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const out = [];
  for (const x of d.scenes) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'B', id: e.id, hex: e.hex });
  for (const x of d.systemBanks) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'C', id: e.id, hex: e.hex });
  return out;
}

function bodyOf(entry) {
  return Uint8Array.from(Buffer.from(entry.hex, 'hex').subarray(0, -1));
}

function textOf(entry) {
  return CP949.decode(Buffer.from(entry.hex, 'hex').subarray(0, -1));
}

function loadFixture() {
  const fix = JSON.parse(fs.readFileSync(FIX, 'utf8'));
  assert.equal(fix.encoding, 'cp949-hex-nul-terminated');
  return fix;
}

/* ---------------- (a) grounded metrics + named UNKNOWNs ---------------- */

test('rop4 dialogue metrics: grounded advances, palette, UNKNOWNs named', () => {
  assert.equal(ROP4_DIALOGUE_HAN_ADVANCE, 10); // GetRealHanWidth @0x7bd2c constant
  assert.equal(ROP4_DIALOGUE_SPACE_ADVANCE, 3); // GetRealEngWidth @0x7bf9c U+0020
  assert.equal(ROP4_DIALOGUE_OTHER_ADVANCE, 7); // GetRealEngWidth @0x7bf9c outside 0x21..0x7E
  assert.deepEqual([...ROP4_DIALOGUE_PALETTE], ['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
  for (const k of ['lineHeight', 'boxRect', 'barRects', 'barOrder', 'asciiAdvance', 'cursorInit', 'pauseWait', 'colorSlots', 'cursorSprite']) {
    assert.ok(typeof ROP4_DIALOGUE_UNKNOWN[k] === 'string' && ROP4_DIALOGUE_UNKNOWN[k].startsWith('UNKNOWN'), `UNKNOWN.${k} named`);
  }
  assert.deepEqual(ROP4_SELECT_BARS, { 104: 3, 105: 2, 106: 3, 107: 2 });
  assert.deepEqual([...ROP4_SELECT_QUESTION_OPS], [106, 107]);
});

test('rop4 dialogue measure: han x10, space x3, ascii UNKNOWN never guessed', () => {
  const han = measureRoP4Run('삭막함', 3);
  assert.equal(han.han, 3);
  assert.equal(han.widthPx, 30);
  assert.equal(han.widthUnknown, false);
  const sp = measureRoP4Run('a b', null);
  assert.equal(sp.space, 1);
  assert.equal(sp.asciiUnknown, 2); // 'a','b' counted, not measured
  assert.equal(sp.widthPx, 3); // only the grounded space advance
  assert.equal(sp.widthUnknown, true);
  const punct = measureRoP4Run('..', null);
  assert.equal(punct.widthPx, 0); // zero grounded width: nothing invented
  assert.equal(punct.widthUnknown, true);
  assert.throws(() => measureRoP4Run('x', 9), RangeError, 'bad color fails closed');
});

/* ---------------- (b) fixture: six real chunks, hex pinned ---------------- */

test('rop4 dialogue fixture: six chunks spanning both bands, hex == scenario', () => {
  const fix = loadFixture();
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  assert.equal(corpus.length, 16701);
  const bankEntries = fix.entries.filter((e) => e.hex);
  const nested = fix.entries.flatMap((e) => (e.hex ? [e] : [e.question, ...(e.options ?? [])]));
  assert.equal(bankEntries.length, 5); // 5 dialogue chunks
  assert.equal(nested.length, 8); // + 3 select strings (question + 2 options)
  for (const e of nested) {
    const c = byKey.get(`${e.assetId}:${e.entryId}`);
    assert.ok(c, `df${e.assetId} e${e.entryId} exists in the corpus`);
    assert.equal(e.hex, c.hex, `df${e.assetId} e${e.entryId} wire hex == scenario`);
    assert.equal(textOf(e), textOf(c));
  }
  const bands = new Set(fix.entries.flatMap((e) => (e.band ? [e.band] : ['B'])));
  assert.ok(bands.has('B') && bands.has('C'), 'both bands spanned');
  const sel = fix.entries.find((e) => e.key === 'select-question-107');
  assert.deepEqual(sel.operands, [0, 0, 213, 214, 215, 9]);
  assert.equal(sel.opcode, 107);
});

test('rop4 dialogue layout: Korean line df173 e2 is one page, colors kept, widths grounded', () => {
  const fix = loadFixture();
  const e = fix.entries.find((x) => x.key === 'korean-line');
  const segs = parseRoP4Markup(bodyOf(e), 'df173 e2');
  // `}눈을 뜨면, 보나마나 {삭막함 넘치는 장소&}겠지.&` (markup spots.json #1):
  // the `&}` pair emits two color events with no text between (no run for 0).
  assert.deepEqual(segs, [
    { t: 'color', color: 4 },
    { t: 'text', s: '눈을 뜨면, 보나마나 ' },
    { t: 'color', color: 3 },
    { t: 'text', s: '삭막함 넘치는 장소' },
    { t: 'color', color: 0 },
    { t: 'color', color: 4 },
    { t: 'text', s: '겠지.' },
    { t: 'color', color: 0 },
  ]);
  const laid = layoutRoP4Dialogue(segs, 'df173 e2');
  assert.equal(laid.stats.pageCount, 1);
  assert.equal(laid.stats.lineCount, 1);
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].empty, false);
  const line = laid.lines[0];
  assert.ok(line.text.includes('삭막함 넘치는 장소'), 'Korean text survives layout');
  assert.deepEqual(line.runs.map((r) => r.color), [4, 3, 4]);
  // Width: han x10 + spaces x3 only; ',' and '.' are ASCII -> UNKNOWN.
  const hanCount = [...line.text].filter((ch) => ch.codePointAt(0) > 0xff).length;
  const spaceCount = [...line.text].filter((ch) => ch === ' ').length;
  assert.equal(line.widthPx, hanCount * 10 + spaceCount * 3);
  assert.equal(line.widthUnknown, true); // ',' and '.' present
});

test('rop4 dialogue layout: Korean pause line df173 e6 is two pages, looks zero-width', () => {
  const fix = loadFixture();
  const e = fix.entries.find((x) => x.key === 'korean-pause-newline');
  const segs = parseRoP4Markup(bodyOf(e), 'df173 e6');
  assert.deepEqual(segs, [
    { t: 'text', s: '형이 얼어 죽을까봐 군불까지 넣어줬나?' },
    { t: 'look', n: 14, raw: '#14' },
    { t: 'pause' },
    { t: 'nl' },
    { t: 'look', n: 18, raw: '#18' },
    { t: 'text', s: '고마워 죽겠네!' },
    { t: 'look', n: 14, raw: '#14' },
  ]);
  const laid = layoutRoP4Dialogue(segs, 'df173 e6');
  assert.equal(laid.stats.pauseCount, 1);
  assert.equal(laid.stats.pageCount, 2);
  assert.equal(laid.stats.nonEmptyPages, 2);
  assert.equal(laid.pages[0].lines[0].text, '형이 얼어 죽을까봐 군불까지 넣어줬나?');
  assert.equal(laid.pages[1].lines[1].text, '고마워 죽겠네!');
  // Look events ride the line zero-width: they add events, not text/pages.
  assert.deepEqual(laid.pages[0].lines[0].events, [{ t: 'look', n: 14, raw: '#14' }]);
  assert.equal(laid.pages[1].lines[1].events.length, 2);
});

test('rop4 dialogue layout: multi-page tutorial df172 e2 is three pages', () => {
  const fix = loadFixture();
  const e = fix.entries.find((x) => x.key === 'multipage-tutorial');
  const segs = parseRoP4Markup(bodyOf(e), 'df172 e2');
  assert.equal(segs.filter((s) => s.t === 'pause').length, 2);
  const laid = layoutRoP4Dialogue(segs, 'df172 e2');
  assert.equal(laid.stats.pauseCount, 2);
  assert.equal(laid.stats.pageCount, 3);
  assert.equal(laid.stats.nonEmptyPages, 3);
  // Leading `;` lays out a faithful empty first line (native line counter @0x7c2dc counts it).
  assert.equal(laid.pages[0].lines[0].text, '');
  assert.ok(laid.pages[0].lines.some((l) => l.text.includes('[아이템 조합]')), 'literal brackets kept');
  assert.ok(laid.pages[0].lines.some((l) => l.runs.some((r) => r.color === 1)), 'color1 header survives');
});

test('rop4 dialogue layout: C-band chunks df350 e6 (pause) and df348 e0 (header)', () => {
  const fix = loadFixture();
  const pause = fix.entries.find((x) => x.key === 'c-pause');
  const laidP = layoutRoP4Dialogue(parseRoP4Markup(bodyOf(pause), 'df350 e6'), 'df350 e6');
  assert.equal(laidP.stats.pauseCount, 1);
  assert.equal(laidP.stats.pageCount, 2);
  const head = fix.entries.find((x) => x.key === 'c-hint');
  assert.equal(textOf(head), '|Team;PanicRoom&');
  const laidH = layoutRoP4Dialogue(parseRoP4Markup(bodyOf(head), 'df348 e0'), 'df348 e0');
  assert.equal(laidH.stats.pageCount, 1);
  assert.equal(laidH.stats.lineCount, 2); // `;` line break @0x7c2dc
  assert.deepEqual(laidH.lines.map((l) => l.text), ['Team', 'PanicRoom']);
  assert.ok(laidH.lines.every((l) => l.runs.every((r) => r.color === 1)), 'color1 spans both lines');
  assert.equal(laidH.lines[0].widthUnknown, true); // ASCII 'Team' unmeasured
});

/* ---------------- (c) select-box layout ---------------- */

test('rop4 select layout: op107 group with question box (scene-53 strings 213/214/215)', () => {
  const fix = loadFixture();
  const sel = fix.entries.find((x) => x.key === 'select-question-107');
  const question = textOf(sel.question);
  const options = sel.options.map(textOf);
  assert.ok(question.length > 0 && options.every((o) => o.length > 0), 'real bank strings');
  const laid = layoutRoP4Select({
    opcode: sel.opcode, options, question, timerSec: sel.operands[0], cursor: 0,
  }, 'scene-53 F12');
  assert.equal(laid.barCount, 2); // 105/107 two bars (SetSelMenu @0xab65c)
  assert.equal(laid.bars.length, 2);
  assert.deepEqual(laid.bars.map((b) => b.index), [0, 1]);
  assert.ok(laid.question && laid.question.text === question, 'question box present for 107');
  assert.equal(laid.timer.sec, 0);
  assert.equal(laid.timer.timed, false); // 0 = untimed
  assert.equal(laid.timer.expiry, 'none'); // untimed: DrawSelect @0x85f90-@0x85f98 never calls DrawSTimer
  assert.equal(laid.cursor.position, 0);
  assert.equal(laid.cursor.maxsel, 2);
  // Cursor bound: SetCurSel @0xab6fc rejects asked >= maxsel.
  assert.throws(() => layoutRoP4Select({ opcode: 107, options, question, timerSec: 0, cursor: 2 }, 'oob'), RangeError);
});

test('rop4 select layout: bar counts and question presence per opcode', () => {
  const q = (op) => (ROP4_SELECT_QUESTION_OPS.includes(op) ? 'Q' : null);
  assert.equal(layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'], question: q(104), timerSec: 10 }).barCount, 3);
  assert.equal(layoutRoP4Select({ opcode: 105, options: ['a', 'b'], question: q(105), timerSec: 20 }).barCount, 2);
  assert.equal(layoutRoP4Select({ opcode: 106, options: ['a', 'b', 'c'], question: q(106), timerSec: 0 }).question.text, 'Q');
  assert.equal(layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'], question: null, timerSec: 0 }).question, null);
  // Fail-closed: wrong bar count, stray/missing question, bad opcode/timer.
  assert.throws(() => layoutRoP4Select({ opcode: 104, options: ['a', 'b'], question: null, timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 106, options: ['a', 'b', 'c'], question: null, timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'], question: 'x', timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 103, options: ['a'], question: null, timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 105, options: ['a', 'b'], question: null, timerSec: -1 }), RangeError);
  assert.throws(() => layoutRoP4Dialogue([{ t: 'bogus' }], 'bad'), RangeError);
});

/* ---------------- (d) page-break rule proven on the corpus ---------------- */

test('rop4 dialogue paging: 1,839 pause-carrying chunks, 1,837 multi-page, 65 with 3+ pages', () => {
  const corpus = loadCorpus();
  assert.equal(corpus.length, 16701);
  const skip = new Set(['197:18', '197:21', '215:13']); // fail-closed markup edges
  // Independent walk (census method: skip CP949 wide units, count narrow 0x60).
  let pauseCarrying = 0;
  let pauseB = 0;
  let pauseC = 0;
  for (const e of corpus) {
    const key = `${e.assetId}:${e.id}`;
    if (skip.has(key)) continue;
    const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
    let hasPause = false;
    for (let i = 0; i < body.length;) {
      const b = body[i];
      if (b >= 0x81 && b <= 0xfe && i + 1 < body.length) {
        const t = body[i + 1];
        if ((t >= 0x41 && t <= 0x5a) || (t >= 0x61 && t <= 0x7a) || (t >= 0x81 && t <= 0xfe)) { i += 2; continue; }
      }
      if (b === 0x60) hasPause = true;
      i += 1;
    }
    if (hasPause) {
      pauseCarrying += 1;
      if (e.band === 'B') pauseB += 1;
      else pauseC += 1;
    }
  }
  assert.equal(pauseCarrying, 1839);
  assert.equal(pauseB, 1355);
  assert.equal(pauseC, 484);
  // Module layout over the same corpus: every pause-carrying chunk reports
  // its pauses, and content pages agree with the walk.
  let multi = 0;
  let threePlus = 0;
  const singlePageWithPause = [];
  for (const e of corpus) {
    const key = `${e.assetId}:${e.id}`;
    if (skip.has(key)) continue;
    const laid = layoutRoP4Dialogue(parseRoP4Markup(bodyOf(e), key), key);
    if (laid.stats.pauseCount >= 1) {
      assert.ok(laid.stats.pageCount >= 1, `${key} pause closes a page`);
      if (laid.stats.nonEmptyPages >= 2) multi += 1;
      else singlePageWithPause.push(key);
      if (laid.stats.pageCount >= 3) threePlus += 1;
    } else {
      assert.equal(laid.stats.pageCount, 1, `${key} pauseless chunk is one page`);
    }
  }
  assert.equal(multi, 1837);
  assert.deepEqual(singlePageWithPause.sort(), ['202:4', '271:4']); // trailing `` `& `` tails
  assert.equal(threePlus, 65);
});

/* ---------------- (e) host notes ---------------- */

test('rop4 dialogue host notes: raster call, colours, cursor, hit areas, select countdown', () => {
  // Was 5; the sixth documents the select countdown, which the choice box draws (DrawSTimer @0x85a3c, select4.js over
  // select-timer.js). A move back to 5 means the countdown host-note was dropped.
  assert.equal(ROP4_DIALOGUE_HOST_NOTES.length, 6);
  const all = ROP4_DIALOGUE_HOST_NOTES.join('\n');
  for (const addr of ['0x7c6d8', '0x375d0', '0xe6ae8', '0xab6fc', '0x85a3c', '0x85874', '0x85f10']) {
    assert.ok(all.includes(addr), `host notes cite ${addr}`);
  }
  assert.ok(all.includes('answers the highlighted bar') && !all.includes('commits nothing'), 'the expiry answer of a highlighted bar is documented');
});
});

// --- tests/rop4-drain.test.js ---
await __suiteDescribe("rop4-drain", async () => {
/** RoP4 marginal-drain ranking + greedy cover (RoP4 job).
 *
 * Owns: this file + tests/fixtures/rop4-drain/. Reads (never writes):
 * src/game/rop4/{opcode,vm-rop4}.js, tests/fixtures/rop4-{scenario,
 * entry-edges,coverage,endings,tier2}/. No browser. No src/ writes.
 *
 * Level: DRAIN — a chunk drains iff its blocker set (unimplemented function
 * ops it contains) is empty. Drain says a chunk stops halting, NOT that a
 * run reaches it or that its conds pass (see ROADMAP.md for the limits).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const DRAIN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8'));
const COV = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const impl = new Set(COV.implementedOps);
const unimpl = COV.ops.filter((o) => !o.impl).map((o) => o.op);

function decodeOps(hex) {
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    ops.push(op);
    i += W[op];
  }
  return ops;
}

// Live chunk map over the dispatch fixpoint (reach2 134 scenes + 95 banks):
// key -> { ops, bl }
function buildChunks() {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const chunks = new Map();
  for (const rec of scenario.scenes) {
    if (!reachS.has(rec.id)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decodeOps(c.hex);
      chunks.set(`scene:${rec.id}:F${c.id}`, {
        ops, bl: [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b),
      });
    }
  }
  for (const rec of scenario.systemBanks) {
    if (!reachB.has(rec.assetId)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decodeOps(c.hex);
      chunks.set(`bank:${rec.assetId}:F${c.id}`, {
        ops, bl: [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b),
      });
    }
  }
  return chunks;
}

const drainsUnder = (chunks, have) => {
  let n = 0;
  for (const v of chunks.values()) if (v.bl.every((o) => have.has(o))) n += 1;
  return n;
};

const marginalFrom = (chunks, have) => unimpl
  .filter((o) => !have.has(o))
  .map((o) => {
    let n = 0;
    for (const v of chunks.values()) {
      if (v.bl.every((x) => have.has(x))) continue;
      if (v.bl.every((x) => have.has(x) || x === o)) n += 1;
    }
    return [o, n];
  })
  .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

test('rop4 drain: live VM set matches census; reachable chunks 4596, baseline 4596', () => {
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  assert.deepEqual([...run].sort((a, b) => a - b), DRAIN.implementedOps);
  assert.equal(DRAIN.implementedOps.length, 106);
  assert.equal(DRAIN.unimplementedOps.length, 15);
  const chunks = buildChunks();
  assert.equal(chunks.size, 4596);
  assert.equal(DRAIN.reachable.chunks, 4596);
  assert.equal(drainsUnder(chunks, impl), 4596);
  assert.equal(DRAIN.baseline, 4596);
  // Tier-2 cross-check is absorbed: +68/+103/+36 are all in the merged set,
  // so the tier-2 drain equals the baseline (the measurement that started
  // the tier2 job, now priced in).
  assert.equal(drainsUnder(chunks, new Set([...impl, 68, 103, 36])), 4596);
  assert.equal(DRAIN.tier2check, 4596);
});

test('rop4 drain: marginal ranking head reproduces live (drain, not appearances)', () => {
  const chunks = buildChunks();
  const live = new Map(marginalFrom(chunks, impl));
  const fix = new Map(DRAIN.marginal.map((m) => [m.op, m.drain]));
  for (const o of unimpl) assert.equal(fix.get(o), live.get(o), `op ${o} marginal`);
  // Full drain: every remaining marginal is 0 (tail131329 landed 13 and 29,
  // the last nonzero pair). The head is op order among zeros.
  assert.equal(DRAIN.marginal[0].op, 8);
  assert.equal(DRAIN.marginal[0].drain, 0);
  const head = Object.fromEntries(DRAIN.marginal.slice(0, 10).map((m) => [m.op, m.drain]));
  assert.deepEqual(head, { 8: 0, 30: 0, 31: 0, 32: 0, 62: 0, 70: 0, 83: 0, 84: 0, 85: 0, 86: 0 });
  // The landed ops price nothing marginally now: they are absent from the
  // marginal lists, which cover only the 15 still-unimplemented ops.
  for (const o of [6, 13, 15, 18, 19, 20, 21, 22, 23, 24, 25, 27, 29, 34, 36, 37, 38, 40, 41, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54, 59, 60, 64, 65, 68, 81, 82, 88, 92, 93, 94, 95, 102, 103, 113, 114, 115, 116, 117, 118, 119, 120]) {
    assert.equal(fix.get(o), undefined, `landed op ${o} is absent from the marginal list`);
  }
});

test('rop4 drain: 15 zero-drain ops named (implementing any one drains nothing)', () => {
  const chunks = buildChunks();
  const liveZeros = marginalFrom(chunks, impl).filter(([, n]) => n === 0).map(([o]) => o);
  assert.deepEqual(DRAIN.zeroDrain, liveZeros);
  assert.deepEqual(DRAIN.zeroDrain, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  // Zero-marginal does NOT mean worthless: 18/20 always co-occurred and
  // landed as a pair (the old greedy curve's pair step, now priced in with
  // the lastmile landing); the landed zero-marginal ops (36/41/48/52/54
  // pre-landing, 88 now — its one scene-77 ending chunk) unlocked in
  // combination and are now priced in. Greedy2 moved 23/29/65 OUT of the
  // zero list (each closes one tail chunk at the curve's end). Wall371922
  // moved 40/60 out (their only blocked chunks rode with 19/37).
});

test('rop4 drain: greedy cover from baseline (empty order, full drain)', () => {
  assert.deepEqual(DRAIN.greedyBase.order, []);
  const c = DRAIN.greedyBase.curve;
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].n, c[0].total, c[0].gain, c[0].op], [0, 4596, 0, null]);
  // No pair step remains: ops 18+20 (the old co-occurring pair, +66) landed
  // with lastmile, and tail131329's 13+29 (the final singles) drain the last
  // two chunks — pure singles ran the whole curve to full drain, and the
  // curve is now the single baseline point.
  const pairs = c.filter((s) => Array.isArray(s.op));
  assert.equal(pairs.length, 0);
  assert.equal(c[c.length - 1].total, 4596);
});

test('rop4 drain: queued diffs absorbed (pending drain equals baseline), greedy head shifts', () => {
  assert.deepEqual(DRAIN.pending.ops, [6, 36, 41, 50, 51, 52, 54, 68, 81, 103]);
  const chunks = buildChunks();
  const haveP = new Set([...impl, ...DRAIN.pending.ops]);
  assert.equal(drainsUnder(chunks, haveP), 4596);
  assert.equal(DRAIN.pending.drain, 4596);
  assert.equal(DRAIN.pending.gainOverBaseline, 0);
  assert.deepEqual(DRAIN.pending.greedy.order, []);
  const c = DRAIN.pending.greedy.curve;
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].n, c[0].total, c[0].gain, c[0].op], [0, 4596, 0, null]);
  assert.equal(c[c.length - 1].total, 4596);
  // The queued ten all landed, so the pending marginal prices the merged
  // state: every remaining marginal is 0, and landed ops are
  // absent from the list.
  const mp = new Map(DRAIN.pending.marginalFromPending.map((m) => [m.op, m.drain]));
  assert.equal(mp.get(13), undefined, 'landed op13 absent from the pending marginal');
  assert.equal(mp.get(29), undefined, 'landed op29 absent from the pending marginal');
  for (const o of DRAIN.pending.ops) assert.equal(mp.get(o), undefined, `landed op ${o} absent`);
});

test('rop4 drain: op80 already drains today (empty set); first blocked tier is {44}', () => {
  const chunks = buildChunks();
  assert.ok(chunks.get('scene:0:F0').ops.includes(80));
  assert.deepEqual(chunks.get('scene:0:F0').bl, []);
  assert.equal(DRAIN.op80.sceneChunks, 254);
  assert.equal(DRAIN.op80.alreadyDraining, 254);
  assert.ok(DRAIN.op80.alreadyExamples.includes('scene:0:F0'));
  assert.deepEqual(DRAIN.op80.minBlocked, []);
});

test('rop4 drain: op111 needs nothing scene-side now (end19/end9 chunks drain)', () => {
  const chunks = buildChunks();
  assert.deepEqual(chunks.get('bank:358:F3').bl, []);
  assert.ok(chunks.get('bank:358:F3').ops.includes(111));
  assert.equal(DRAIN.op111.bankChunks, 65);
  assert.equal(DRAIN.op111.sceneChunks, 39);
  assert.deepEqual(DRAIN.op111.minOverall[0], { chunk: 'bank:350:F25', blockers: [], endings: [32] });
  assert.deepEqual(DRAIN.op111.minSceneLocal, { chunk: 'scene:103:F2', blockers: [], endings: [7] });
});

test('rop4 drain: per-ending table covers all 29 fixpoint ending scenes', () => {
  assert.deepEqual(DRAIN.perEnding.map((e) => e.scene), [6, 7, 8, 33, 34, 51, 58, 67, 70, 71, 75, 77, 79, 83, 86, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  for (const e of DRAIN.perEnding) {
    assert.ok(e.sceneChunks.length > 0, `scene ${e.scene}: no scene-local op111 chunk`);
    assert.ok(e.endingIds.length > 0, `scene ${e.scene}: no endings.json claim`);
    assert.equal(e.minBlockers.length, Math.min(...e.sceneChunks.map((s) => s.blockers.length)));
  }
  // All 29 ending scenes drain scene-locally now: scenes 6/67/70/71/79
  // joined on op92 (their F-blockers were exactly [92]) and scene 77 on
  // op88 (its [18,20,88] collapsed to [88] with lastmile, now cleared).
  // Nothing stands at 1 op; nothing is at 2.
  const draining = DRAIN.perEnding.filter((e) => e.minBlockers.length === 0).map((e) => e.scene);
  assert.deepEqual(draining, [6, 7, 8, 33, 34, 51, 58, 67, 70, 71, 75, 77, 79, 83, 86, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  const atOne = DRAIN.perEnding.filter((e) => e.minBlockers.length === 1).map((e) => e.scene);
  assert.deepEqual(atOne, []);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 77).minBlockers, []);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 6).minBlockers, []);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 104).minBlockers, []);
  // The queued ten all landed, so the pending remainder equals the minimum
  // everywhere (the pending set adds nothing post-landing).
  for (const e of DRAIN.perEnding) assert.deepEqual(e.pendingRemaining, e.minBlockers);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 112).pendingRemaining, []);
});

test('rop4 drain: census appearance numbers reproduce exactly; prose tail list is the error', () => {
  const chunks = buildChunks();
  const live = new Map();
  for (const [, v] of chunks) for (const o of new Set(v.ops)) live.set(o, (live.get(o) || 0) + 1);
  for (const o of COV.ops) assert.equal(live.get(o.op) || 0, o.reachChunks, `op ${o.op} reachChunks`);
  assert.deepEqual(DRAIN.censusCheck.appearanceMismatches, []);
  // The 12 ops COVERAGE.md section 2 calls zero-reach are nonzero in coverage.json itself.
  const byOp = new Map(COV.ops.map((o) => [o.op, o.reachChunks]));
  assert.deepEqual(Object.fromEntries([21, 22, 24, 29, 40, 43, 52, 82, 88, 94, 102, 115].map((o) => [o, byOp.get(o)])),
    { 21: 4, 22: 3, 24: 2, 29: 1, 40: 3, 43: 2, 52: 3, 82: 2, 88: 6, 94: 6, 102: 14, 115: 8 });
});
});

// --- tests/rop4-ending17.test.js ---
await __suiteDescribe("rop4-ending17", async () => {
/** RoP4 ending 17: 79 -> 78 navigation verdict (consumed arrival, not a wrong edge).
 *
 * Frozen route (tests/fixtures/rop4-routes/ending-17.json, read-only here):
 * enter 79 -> tap dispatch cond 24 (gate selectSwitchEq [11,0]) -> run F5
 * to op111[17] @153 (raw 6f11). This file decides which of the two it is:
 * a wrong derivation, or a correct route whose arrival is consumed.
 *
 * Verdict pinned below: CONSUMED ARRIVAL. The site, gate and recorded
 * answer are all byte-correct and the full native chain walks live; what
 * fails is the harness-shaped first step, because loader-frame entry of a
 * fresh 79 always leaves via its own chunk-final op80 before any dispatch
 * can run in 79. No browser, no images, no VM/derivation edits.
 */


const HERE = fileURLToPath(new URL('.', __TESTS_URL));
const SCENARIO_FILE = path.join(HERE, 'fixtures', 'rop4-scenario', 'scenario.json');
const ROUTE_FILE = path.join(HERE, 'fixtures', 'rop4-routes', 'ending-17.json');
const HANDWALK_FILE = path.join(HERE, 'fixtures', 'rop4-ending17', 'handwalk.json');

const hexToBytes = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const s16 = (lo, hi) => {
  const w = (lo & 0xff) | ((hi & 0xff) << 8);
  return w > 32767 ? w - 65536 : w;
};

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE, 'utf8')));
}

function freshSession(scenario) {
  const sceneMap = (record) => ({
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  });
  const maps = [
    ...[...scenario.byScene.values()].map(sceneMap),
    ...[...scenario.bySystem.values()].map(sceneMap),
  ];
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Drain to idle like the corpus replay driver (selects answered bar 0). */
function drain(session, cap = 9000) {
  const selects = [];
  let steps = 0;
  for (;;) {
    if (session.error) return { stopped: 'halt', message: session.error.message, steps, selects };
    const snap = session.snapshot();
    const queueEmpty = (snap.queue ?? []).length === 0;
    if (snap.wait === null && queueEmpty && session.pendingMapId == null && session.rop4PendingGoto == null) {
      return { stopped: 'idle', steps, selects };
    }
    steps += 1;
    if (steps > cap) return { stopped: 'stall', steps, selects };
    const w = snap.wait;
    if (w === 'dialogue') session.advanceDialogue();
    else if (w === 'popup') session.dismissPopup();
    else if (w === 'select') {
      selects.push({
        opcode: session.select?.opcode ?? null,
        chunkId: session.select?.chunkId ?? null,
        groupBase: session.select?.groupBase ?? null,
        options: session.select?.options?.length ?? null,
      });
      session.respondSelect(0);
    } else if (w === 'route') session.respondRoute(0);
    else if (w === 'showTitle') session.advanceShowTitle();
    else if (w === 'itemPopup') session.dismissItemPopup();
    else if (w === 'minigame') session.resolveMinigame(true);
    else if (w === 'qte') session.resolveQte(true);
    else if (w === 'battle') session.resolveBattle(2);
    else if (w === 'gameover') return { stopped: 'gameover', steps, selects };
    else session.tick();
  }
}

function condFuncRefs(record, condId) {
  const fc = record.functions.chunks.length;
  const chunk = record.conditions.chunks.find((c) => c.id === condId);
  const nodes = parseRoP4ConditionChunk(hexToBytes(chunk.hex), fc, { mapId: record.id, chunkId: condId }, ROP4_GEOMETRY);
  const refs = [];
  const walk = (list, preds) => {
    for (const n of list) {
      if (n.kind === 'func') refs.push({ func: n.id, offset: n.offset, preds: preds.slice() });
      else if (n.kind === 'cond') preds.push(n);
      else if (n.kind === 'branch') for (const b of n.branches) walk(b, preds.slice());
    }
  };
  walk(nodes, []);
  return refs;
}

test('ending17 static: frozen route matches the hand-walked bytes', () => {
  const route = JSON.parse(fs.readFileSync(ROUTE_FILE, 'utf8'));
  const hand = JSON.parse(fs.readFileSync(HANDWALK_FILE, 'utf8'));
  assert.equal(route.site.scene, 79);
  assert.equal(route.site.funcChunk, 5);
  assert.equal(route.site.byteOffset, 153);
  assert.equal(route.site.rawHex, '6f11');
  assert.equal(route.gate.condChunk, 24);
  assert.deepEqual(route.steps.find((s) => s.dispatch !== undefined).gate, [
    { code: 10, name: 'selectSwitchEq', operands: [11, 0] },
  ]);
  // Hand-walk fixture agrees with the frozen route on site/gate/answer.
  assert.equal(hand.site.funcChunk, route.site.funcChunk);
  assert.equal(hand.site.byteOffset, route.site.byteOffset);
  assert.equal(hand.c24_79.branches[1].func, 5);
});

test('ending17 static: 79 entry always leaves (C0 else -> F0 -> op80 78)', () => {
  const sc = loadScenario();
  const r79 = sc.byScene.get(79);
  const refs = condFuncRefs(r79, 0);
  // Else arm queues F0 on a fresh event bank (all cond-3 tests need a set
  // bit; the outer cond 18 setEdgeMap is a non-state setter, not a gate).
  const f0ref = refs.find((r) => r.func === 0);
  assert.ok(f0ref, 'C0 routes an arm to F0');
  assert.ok(f0ref.preds.every((p) => p.code === 18), 'F0 arm gated only by non-state cond 18');
  const f0 = r79.functions.chunks.find((c) => c.id === 0);
  const ins = decodeRoP4Function(f0.hex, { mapId: r79.id, chunkId: 0 });
  const last = ins[ins.length - 1];
  assert.equal(last.opcode, 80);
  assert.deepEqual(Array.from(last.operands), [78, 0]);
  assert.equal(last.offset, 229);
});

test('ending17 static: 78 entry holds (C0 else -> F0, no op80) and has no cond 24', () => {
  const sc = loadScenario();
  const r78 = sc.byScene.get(78);
  const refs = condFuncRefs(r78, 0);
  assert.ok(refs.some((r) => r.func === 0 && r.preds.length === 0), '78/C0 else arm queues F0');
  const f0 = r78.functions.chunks.find((c) => c.id === 0);
  const ins = decodeRoP4Function(f0.hex, { mapId: r78.id, chunkId: 0 });
  assert.ok(ins.every((i) => i.opcode !== 80), '78/F0 carries no op80 transition');
  // events4 H1: evtIdx IS the cond index; 78 banks only 0..14 so 24 dangles.
  const res = resolveEvtIdx(r78, 24);
  assert.equal(res.status, 'dangle');
});

test('ending17 static: C24 branch order gives row 0 -> F5, and F5 carries the site after op26', () => {
  const sc = loadScenario();
  const r79 = sc.byScene.get(79);
  const refs = condFuncRefs(r79, 24);
  assert.deepEqual(refs.map((r) => r.func), [6, 5]);
  assert.deepEqual(Array.from(refs[0].preds[0].operands), [11, 1]);
  assert.deepEqual(Array.from(refs[1].preds[0].operands), [11, 0]);
  const f5 = r79.functions.chunks.find((c) => c.id === 5);
  const ins = decodeRoP4Function(f5.hex, { mapId: r79.id, chunkId: 5 });
  // Head drains its own gate latch: op118[11,0,0] writes idx44 := 0.
  assert.equal(ins[0].opcode, 118);
  assert.deepEqual(Array.from(ins[0].operands), [11, 0, 0]);
  const at = ins.findIndex((i) => i.offset === 153);
  assert.equal(ins[at].opcode, 111);
  assert.deepEqual(Array.from(ins[at].operands), [17]);
  assert.equal(ins[at - 1].opcode, 26);
  assert.equal(ins[at - 1].offset, 152);
  // F1 presents the select that feeds this gate, then chains op35[24].
  const f1 = r79.functions.chunks.find((c) => c.id === 1);
  const ins1 = decodeRoP4Function(f1.hex, { mapId: r79.id, chunkId: 1 });
  const sel = ins1.find((i) => i.opcode === 107);
  assert.deepEqual(Array.from(sel.operands.slice(-1)), [11]);
  const tail = ins1[ins1.length - 1];
  assert.equal(tail.opcode, 35);
});

test('ending17 live: fresh enter 79 navigates to 78 (arrival consumed by op80)', () => {
  const sc = loadScenario();
  const session = freshSession(sc);
  session.loadMap(79);
  const d = drain(session);
  assert.equal(d.stopped, 'idle');
  assert.deepEqual(d.selects, []);
  assert.equal(session.mapId, 78);
  assert.equal(session.pendingMapId, null);
  const types = session.effects.map((e) => e.type);
  assert.ok(types.includes('transition'), 'transition effect observed (observe the transition)');
  const tr = session.effects.find((e) => e.type === 'transition');
  assert.equal(tr.mapId, 79);
  assert.equal(tr.targetMapId, 78);
  // The entry chunk ran first: its event-switch writes latch globally.
  assert.equal(getSwitchEvent(session.game, 734), 1);
  // Post-drain select state reads 0 — the latch story needs the effects, not this cell.
  assert.equal(getSwitchSelect4(session.game, 44), 0);
});

test('ending17 live: native chain on re-entry walks to the site and unlocks after gameover resolve', () => {
  const sc = loadScenario();
  const session = freshSession(sc);
  session.loadMap(79);
  drain(session);
  assert.equal(session.mapId, 78);
  assert.equal(getSwitchEvent(session.game, 734), 1);

  // Second entry: C0 arm2 (734) routes to F1, which stays in 79.
  const fxMark = session.effects.length;
  session.loadMap(79);
  assert.deepEqual(session.funcQueue.map((e) => e.id), [1]);
  const d2 = drain(session);
  assert.equal(d2.stopped, 'gameover');
  assert.equal(session.mapId, 79);
  // The recorded answer is the right one: F1's select is groupBase 11, bar 0 latches idx44.
  assert.deepEqual(d2.selects.map((s) => s.groupBase), [11]);
  // C24 dispatched through F1's op35 tail and queued F5 (park head names it).
  const head = session.funcQueue.find((e) => e.pc > 0 && e.pc <= e.instructions.length);
  assert.equal(head.id, 5);
  const prev = head.instructions[head.pc - 1];
  const next = head.instructions[head.pc];
  assert.equal(prev.opcode, 26);
  assert.equal(next.opcode, 111);
  assert.deepEqual(Array.from(next.operands), [17]);
  // One-shot proof: the latch read after the drain is 0, but the effects
  // show it latched (selectResult) then drained (selectWrite idx44 := 0).
  assert.equal(getSwitchSelect4(session.game, 44), 0);
  const post = session.effects.slice(fxMark);
  assert.ok(post.some((e) => e.type === 'eventGoto'), 'op35 chain to C24 observed');
  const clr = post.find((e) => e.type === 'selectWrite');
  assert.equal(clr.index, (11 << 2) + 0);
  assert.equal(clr.value, 0);

  // Host-gated gameover resolve lets the same chunk resume into op111[17].
  const bitMark = session.effects.length;
  session.resolveGameOver();
  const d3 = drain(session);
  assert.equal(d3.stopped, 'idle');
  const hit = session.effects.slice(bitMark).find((e) => e.type === 'ending' && e.endingId === 17);
  assert.ok(hit, 'op111[17] ending effect observed after resolve');
  assert.equal(getSwitchEnd(session.profile, 17, ROP4_ENDING_LAYOUT), 1);
});

test('ending17 replay pin: the corpus driver walks the approach through to the site', () => {
  // Two landings moved this pin in turn. op46 unblocked the walk past the old
  // ENTRY-NAVIGATED stop, leaving it parked at the op26 gameover one step
  // before the op111[17] site; then the replay's drain learned to call
  // resolveGameOver — mirroring what the browser host already did — and the
  // approach now runs through to the site itself. A move back to
  // PARKED-GAMEOVER would mean the resolve was lost; a move to
  // ENTRY-NAVIGATED would mean the scripted 78 -> 79 return regressed.
  const res = replayEnding(17, { satisfy: true });
  assert.equal(res.status, 'ARRIVED');
  assert.equal(res.via, 'approach');
  // s16 helper above is the op80/cond3 operand shape used by the hand walk.
  assert.equal(s16(222, 2), 734);
});
});

// --- tests/rop4-endings.test.js ---
await __suiteDescribe("rop4-endings", async () => {
/** RoP4 ending-site census — VM-INDEPENDENT static lock (no browser, no VM).
 *
 * The route corpora Pack 4 will mine are produced BY a VM, so a VM-semantics
 * bug would bake itself identically into both sides of any replay comparison
 * (oracle circularity — RoP2's cond-6 incident). This test closes that hole
 * from the OTHER direction: it re-derives, from the native scenario bytes
 * alone (parsers in src/game/rop4/{scenario,cond,opcode}.js — never the VM),
 * where all 40 endings live (op111 sites), what gates dominate each terminal
 * func, and whether the Ending catalog's `scene` agrees with the bytes.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-endings');
const read = (p) => fs.readFileSync(p, 'utf8');
const DOC = JSON.parse(read(path.join(FIX, 'endings.json'))).endings;

/** Measured op111 site census (124 sites); the re-derivation lock below is the
 *  real guard, this table makes a drift readable at a glance. */
const EXPECTED_COUNTS = {
  0: 1, 1: 3, 2: 1, 3: 2, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2,
  10: 1, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 18: 1, 19: 20,
  20: 4, 21: 2, 22: 1, 23: 1, 24: 1, 25: 1, 26: 1, 27: 1, 28: 8, 29: 3,
  30: 1, 31: 1, 32: 1, 33: 3, 34: 1, 35: 1, 36: 1, 37: 1, 38: 1, 39: 45,
};

test('rop4 endings: the fixture re-derives byte-identically from the scenario bytes (lock)', () => {
  const fresh = buildDoc();
  const tracked = JSON.parse(read(path.join(FIX, 'endings.json')));
  assert.deepEqual(fresh, tracked,
    'endings.json no longer matches a fresh static derivation — scenario data or the parsers moved; node tests/fixtures/rop4-endings/extract-endings.mjs');
});

test('rop4 endings: the chain imports no VM and constructs no session', () => {
  const src = read(path.join(FIX, 'extract-endings.mjs'));
  for (const banned of ['vm-', 'vm.js', 'GameSession', 'state4', 'registry', 'new Session', 'createSession']) {
    assert.ok(!src.includes(banned), `extractor must never reference a VM/session (${banned})`);
  }
  assert.ok(!/import[^;]*\bsession\b/i.test(src), 'extractor must never import a session');
  assert.ok(src.includes('scenario.js') && src.includes('cond.js') && src.includes('opcode.js'),
    'the chain is built from the committed parsers only');
});

test('rop4 endings: all 40 ids 0..39 represented, 124 sites, namespace is endings (not events/items)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[111], 1, 'op111 carries exactly one operand byte (the ending id)');
  assert.deepEqual(Object.keys(DOC).map(Number).sort((a, b) => a - b), [...Array(40).keys()]);
  let total = 0;
  for (let id = 0; id < 40; id += 1) {
    const e = DOC[id];
    assert.equal(e.siteCount, EXPECTED_COUNTS[id], `ending ${id} site count`);
    assert.equal(e.sites.length, e.siteCount);
    total += e.siteCount;
    for (const s of e.sites) {
      assert.equal(s.op, 111);
      assert.equal(s.ending, id, 'the op111 operand IS the ending id (own namespace, not event/item)');
      assert.equal(s.rawHex.slice(0, 2), '6f', 'op byte is 0x6f = 111');
      assert.equal(s.rawHex.slice(2), id.toString(16).padStart(2, '0'), 'operand byte is the ending id');
    }
  }
  assert.equal(total, 124, 'corpus op111 site census');
});

test('rop4 endings: every terminal func has a static gate (cond chunk -> func ref)', () => {
  for (let id = 0; id < 40; id += 1) {
    const e = DOC[id];
    for (const b of e.gates) {
      assert.ok(b.gates.length > 0, `ending ${id} bank asset ${b.asset}: no cond chunk references F${b.funcs}`);
      for (const g of b.gates) {
        for (const r of g.refs) {
          for (const p of r.preds) {
            assert.ok(Number.isInteger(p.code) && p.code >= 0 && p.code <= 18, 'predicate code in the RoP4 19-code space');
            assert.ok(typeof p.name === 'string' && Array.isArray(p.operands));
          }
        }
      }
    }
  }
});

test('rop4 endings: op35 park-and-dispatch chains (the RoP2-op21 analogue, VM-free)', () => {
  const tracked = JSON.parse(read(path.join(FIX, 'endings.json')));
  const d = tracked.dispatch;
  assert.equal(d.op, 35, 'the park-and-dispatch opcode is op35 (pump latch 0x23 @0x89390)');
  assert.equal(d.latch, 0x23);
  assert.equal(d.hopCap, 4, 'hop cap covers every simple park path the bytes contain (depths 1..4 exercised, 5+ zero)');
  assert.deepEqual(d.dynamicOps, [34, 41, 45], 'latch arms with dynamic targets are recorded, never followed');
  assert.deepEqual(d.chainEndingIds, [1, 2, 6, 13, 17, 18, 23, 24, 25, 26, 27, 32, 36, 37, 38, 39],
    '16 of the 40 endings gain a chain-reachable gate that direct refs alone missed');
  assert.deepEqual(d.oorSites, [], 'no out-of-range op35 park sits in an ending bank (native no-op @0xa00c8)');
  // Every chain hop re-decodes from the bytes: the hopped-from func really
  // holds op35[chunk] at op35Offset, and every chunk id is a cond chunk of
  // the same bank (cond namespace, never an ending/event id).
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  let depths = new Set();
  let chains = 0;
  for (let id = 0; id < 40; id += 1) {
    const e = tracked.endings[id];
    let sum = 0;
    for (const b of e.gates) {
      sum += b.chains.length;
      const record = b.bank === 'scene' ? scenario.byScene.get(b.scene) : scenario.bySystem.get(b.asset);
      const cc = record.conditions.chunks.length;
      for (const c of b.chains) {
        chains += 1;
        depths.add(c.depth);
        assert.ok(c.depth >= 1 && c.depth <= d.hopCap, `ending ${id}: chain depth in 1..${d.hopCap}`);
        assert.ok(c.headCondChunk >= 0 && c.headCondChunk < cc, 'head chunk in cond range');
        assert.ok(c.innerCondChunk >= 0 && c.innerCondChunk < cc, 'inner chunk in cond range');
        for (const h of c.hops) {
          assert.ok(h.chunk >= 0 && h.chunk < cc, 'hop target in cond range (else a native no-op)');
          const fchunk = record.functions.chunks.find((x) => x.id === h.func);
          assert.ok(fchunk, `F${h.func} present in asset ${b.asset}`);
          const hit = decodeRoP4Function(fchunk.hex, { mapId: record.id, chunkId: fchunk.id })
            .find((i) => i.offset === h.op35Offset);
          assert.ok(hit, `an instruction starts at the hop offset F${h.func}@${h.op35Offset}`);
          assert.equal(hit.opcode, 35, 'the hop instruction IS op35');
          const signed = hit.operands[0] > 127 ? hit.operands[0] - 256 : hit.operands[0];
          assert.equal(signed, h.chunk, 'the hop chunk is s8(op35 operand) — the stashed byte');
        }
        for (const p of [...c.headPreds, ...c.preds]) {
          assert.ok(Number.isInteger(p.code) && p.code >= 0 && p.code <= 18, 'chain pred code in the RoP4 19-code space');
          assert.ok(typeof p.name === 'string' && Array.isArray(p.operands));
        }
      }
    }
    assert.equal(e.chainGates, sum, `ending ${id}: chainGates counts its banks' chains`);
  }
  assert.ok(chains > 0 && depths.has(1) && depths.has(4), `chains exercise depths 1..4 (saw [${[...depths].sort().join(',')}])`);
});

test('rop4 endings: catalog scene cross-check (agreements + the valuable disagreements)', () => {
  const agree = [6, 18, 25];
  const disagree = [36, 37, 38, 39];
  for (let id = 0; id < 40; id += 1) {
    const e = DOC[id];
    if (agree.includes(id)) {
      assert.equal(e.catalogAgreement, 'agree-scene-idx', `ending ${id}: catalog scene ${e.catalogScene} must read as a scene idx`);
      assert.ok(e.sites.some((s) => s.scene === e.catalogScene));
    } else if (disagree.includes(id)) {
      assert.equal(e.catalogAgreement, 'disagree', `ending ${id}: catalog scene ${e.catalogScene} matches no site under either reading`);
    } else {
      assert.equal(e.catalogScene, -1, `ending ${id}: catalog carries no scene claim`);
      assert.equal(e.catalogAgreement, 'no-claim');
    }
  }
});

test('rop4 endings: four byte-exact spot checks (raw hex vs decoded op/operand/chunk)', () => {
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  const spots = [
    { ending: 6, bank: 'scene', scene: 23, asset: 195, funcChunk: 1, byteOffset: 21, rawHex: '6f06' },
    { ending: 18, bank: 'scene', scene: 58, asset: 230, funcChunk: 1, byteOffset: 7, rawHex: '6f12' },
    { ending: 25, bank: 'scene', scene: 88, asset: 260, funcChunk: 4, byteOffset: 13, rawHex: '6f19' },
    { ending: 36, bank: 'system', scene: null, asset: 456, funcChunk: 1, byteOffset: 22, rawHex: '6f24' },
  ];
  assert.equal(spots.length, 4);
  for (const sp of spots) {
    const record = sp.bank === 'scene' ? scenario.byScene.get(sp.scene) : scenario.bySystem.get(sp.asset);
    assert.ok(record, `bank asset ${sp.asset} present`);
    assert.equal(record.assetId, sp.asset);
    const chunk = record.functions.chunks.find((c) => c.id === sp.funcChunk);
    assert.ok(chunk, `F${sp.funcChunk} present in asset ${sp.asset}`);
    assert.equal(chunk.hex.slice(sp.byteOffset * 2, sp.byteOffset * 2 + 4), sp.rawHex, 'raw bytes at the site');
    const ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
    const hit = ins.find((i) => i.offset === sp.byteOffset);
    assert.ok(hit, 'an instruction starts exactly at the site offset');
    assert.equal(hit.opcode, 111);
    assert.deepEqual(Array.from(hit.operands), [sp.ending]);
    const fixtureHit = DOC[sp.ending].sites.find((s) => s.asset === sp.asset && s.funcChunk === sp.funcChunk && s.byteOffset === sp.byteOffset);
    assert.ok(fixtureHit, 'the fixture records this exact site');
    assert.equal(fixtureHit.rawHex, sp.rawHex);
  }
});
});

// --- tests/rop4-entry-edges.test.js ---
await __suiteDescribe("rop4-entry-edges", async () => {
/** RoP4 entry-edge class: system-bank (Band-C) chaining + the hub gate.
 *
 * The static placement+entry graph strands 169 scenes (tests/rop4-graph.test.js:
 * reachable {0,48,163}, all 35 ending scenes out). This test locks the missing
 * edge class that reconnects part of it — all re-derived live from the
 * committed scenario fixture + the opcode widths, with tallies hard-coded so
 * content drift fails loudly. Reads only; writes nothing under `src/`.
 *
 * Findings locked here:
 *  - the transition cell (GOT+0x328 struct +2, read by ChangeLoadRes @0x96944)
 *    has exactly TWO binary-wide writers: script op80 @0x8b32c (sole script
 *    writer) and a native zeroing reset @0x8f910 (fn 0x8f8e8, from 0x8fcb0 /
 *    0x8fd24) — no menu / save-load / second script writer exists;
 *  - 127/139 C-band banks (344..482) contain op80 (247 sites): chaining edges
 *    the graph has no rows for (scene -> bank -> scene, plus bank -> bank);
 *  - hub scene 163 primes its own gate (F3/F6/F8/F10 write events
 *    167..170 via op112) and its sole onward op80 F25 -> 176 (= bank 348)
 *    sits behind C25 cond-3 on those events — but NO map-163 placement
 *    carries evtIdx 25 (door 23, zones 6..22, colAni 6..10), so the dispatch
 *    is not a tap: it needs a dynamic (menu/timer/select-result) dispatch;
 *  - bank 349 is the chapter/stage select: entry C0 is a 13-arm event branch
 *    over chapter flags 172/173/174/179/180/181/182 (each written by one
 *    entering scene's ownunlock chunk), every arm runs a routeSelect menu
 *    (op41 ids 9..21), and conds C1..C8 fan out via op80 to scenes
 *    90/98/103/113/127/138/150 (+208 = bank 380);
 *  - folding C-chains in as static candidates (guards ignored, same
 *    candidates-not-routes bar as the graph) reaches 60 scenes / 95 banks /
 *    14 of 35 ending scenes. Still out: the early game (1..89 largely),
 *    123..126, 149, 151..162, 164..171 and 21 ending scenes.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FIXDIR = path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const scenario = loadRoP4Scenario(read(SCENARIO));
const W = FUNCTION_WIDTHS_ROP4;

function scanOp(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      const n = W[op];
      const ops = [...b.subarray(i, i + n)];
      i += n;
      if (op === want) {
        let v = ops[0] | (ops[1] << 8);
        if (v > 32767) v -= 65536;
        out.push({ chunk: c.id, ops, v });
      }
    }
  }
  return out;
}

const allBanks = [...scenario.byScene.values(), ...scenario.bySystem.values()];

test('rop4 entry edges: 127/139 C-band banks hold op80 (247 sites)', () => {
  const fix = read(path.join(FIXDIR, 'cbanks.json'));
  let withOp = 0;
  let sites = 0;
  for (const rec of scenario.bySystem.values()) {
    const st = scanOp(rec, 80);
    if (st.length > 0) withOp += 1;
    sites += st.length;
  }
  assert.equal(withOp, fix.sysBanksWithOp80);
  assert.equal(sites, fix.sysOp80Sites);
  assert.equal(withOp, 127);
  assert.equal(sites, 247);
});

test('rop4 entry edges: 13 scenes target C-banks, 8 C-banks target scenes', () => {
  const fix = read(path.join(FIXDIR, 'cbanks.json'));
  const sToB = {};
  for (const rec of scenario.byScene.values()) {
    const st = scanOp(rec, 80).filter((x) => x.v >= 172 && x.v <= 310);
    if (st.length > 0) sToB[rec.id] = st.map((x) => x.v + 172).sort((a, b) => a - b);
  }
  assert.deepEqual(
    Object.keys(sToB).map(Number).sort((a, b) => a - b),
    [48, 88, 89, 91, 97, 102, 112, 125, 137, 147, 154, 163, 171],
  );
  const bToS = {};
  for (const rec of scenario.bySystem.values()) {
    const st = scanOp(rec, 80).filter((x) => x.v >= 0 && x.v <= 171);
    if (st.length > 0) bToS[rec.id] = [...new Set(st.map((x) => x.v))].sort((a, b) => a - b);
  }
  assert.deepEqual(
    Object.keys(bToS).map(Number).sort((a, b) => a - b),
    [347, 348, 349, 368, 369, 376, 453, 462],
  );
  assert.deepEqual(bToS[349], [90, 98, 103, 113, 127, 138, 150]);
  assert.deepEqual(bToS[348], [28]);
  assert.deepEqual(fix.bankToScene[349].map((x) => x.target).sort((a, b) => a - b),
    [90, 98, 103, 113, 127, 138, 150]);
});

test('rop4 entry edges: hub 163 primes events 167..170 itself; evt25 has no tap', () => {
  const fix = read(path.join(FIXDIR, 'hub163.json'));
  const sc163 = scenario.byScene.get(163);
  // Sole onward op80: F25 -> 176 (= asset/bank 348).
  assert.deepEqual(findOp80Targets(sc163.functions.chunks.find((c) => c.id === 25).hex),
    [{ offset: 190, target: 176 }]);
  // The four gate events are written ONLY by hub-163's own funcs.
  for (const ev of [167, 168, 169, 170]) {
    const writers = [];
    for (const rec of allBanks) {
      for (const h of scanOp(rec, 112)) {
        if (h.v === ev) writers.push(`${rec.id}/F${h.chunk}`);
      }
    }
    assert.equal(writers.length, 1, `event ${ev} must have exactly one writer`);
    assert.deepEqual(fix.eventWriters[ev].length, 1);
  }
  assert.deepEqual(fix.eventWriters[167], [{ bank: 163, chunk: 3, ops: [167, 0, 1] }]);
  assert.deepEqual(fix.eventWriters[170], [{ bank: 163, chunk: 6, ops: [170, 0, 1] }]);
  assert.deepEqual(fix.eventWriters[169], [{ bank: 163, chunk: 8, ops: [169, 0, 1] }]);
  assert.deepEqual(fix.eventWriters[168], [{ bank: 163, chunk: 10, ops: [168, 0, 1] }]);
  // C25 demands all four; evt25 resolves to C25 and reaches op80 -> 176.
  const t25 = reachableTransitions(sc163, 25);
  assert.deepEqual(t25.refs.flatMap((r) => r.targets.map((x) => x.target)), [176]);
  // But no placement on map 163 carries evtIdx 24/25: door 23, zones 6..22,
  // colAni 6..10 — the onward dispatch is not a tap (UNKNOWN dispatcher:
  // dynamic menu/timer/select-result path, not edge-map {1,2,3}, not timer 11).
  for (const e of [24, 25]) {
    assert.ok(![...fix.mapPlacements.zoneEvts, ...fix.mapPlacements.colAniEvts,
      ...fix.mapPlacements.doorEvt].includes(e), `evt${e} must have no placement`);
  }
  assert.equal(resolveEvtIdx(sc163, 25).status, 'chunk');
});

test('rop4 entry edges: bank 349 is the chapter select (13-arm entry, op41 menus, C1..C8 fan-out)', () => {
  const b349 = scenario.bySystem.get(349);
  // Entry C0: 13 first-true-wins arms over chapter flags, default F0.
  const nodes = parseRoP4ConditionChunk(
    Buffer.from(b349.conditions.chunks.find((c) => c.id === 0).hex, 'hex'),
    b349.functions.chunks.length, { mapId: 349, chunkId: 0 }, ROP4_GEOMETRY,
  );
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'branch');
  assert.equal(nodes[0].branches.length, 13);
  const armFuncs = nodes[0].branches.map((arm) => arm[arm.length - 1].id);
  assert.deepEqual(armFuncs.slice(0, 6), [15, 14, 13, 12, 11, 10]);
  assert.equal(armFuncs[armFuncs.length - 1], 0);
  const gateEvents = nodes[0].branches.slice(0, 12).map((arm) => arm[0].operands[0]);
  assert.deepEqual([...new Set(gateEvents)].sort((a, b) => a - b),
    [172, 173, 174, 179, 180, 181, 182]);
  // Every entry arm runs a routeSelect menu (op41): the onward hop needs the
  // menu dispatch, so C-chains are candidates, never routes.
  for (const fid of [0, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
    const chunk = b349.functions.chunks.find((c) => c.id === fid);
    const bytes = Buffer.from(chunk.hex, 'hex');
    let i = 0;
    let lastOp = -1;
    while (i < bytes.length) {
      const op = bytes[i++];
      i += W[op];
      lastOp = op;
    }
    assert.equal(lastOp, 41, `349 F${fid} must end in op41 routeSelect`);
  }
  // Conds C1..C8 fan out via op80 to chapter scenes (+208 = bank 380).
  const fan = {};
  for (const cid of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const refs = reachableTransitions(
      { ...b349, id: 349 }, cid,
    ).refs.flatMap((r) => r.targets.map((x) => x.target));
    fan[cid] = refs;
  }
  assert.deepEqual(
    [...new Set(Object.values(fan).flat())].sort((a, b) => a - b),
    [90, 98, 103, 113, 127, 138, 150, 208],
  );
});

test('rop4 entry edges: closure with C-chains is 60 scenes / 14 of 35 endings (candidates)', () => {
  const fix = read(path.join(FIXDIR, 'closure.json'));
  const graph = read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json'));
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  for (const e of graph.entry.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  const sToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set(scanOp(rec, 80).filter((x) => x.v >= 172 && x.v <= 310).map((x) => x.v + 172));
    if (st.size > 0) sToB.set(rec.id, st);
  }
  const bToS = new Map();
  const bToB = new Map();
  for (const rec of scenario.bySystem.values()) {
    const all = scanOp(rec, 80);
    const ts = new Set(all.filter((x) => x.v >= 0 && x.v <= 171).map((x) => x.v));
    const tb = new Set(all.filter((x) => x.v >= 172 && x.v <= 310).map((x) => x.v + 172));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const seenS = new Set([0]);
  const seenB = new Set();
  const queue = [['s', 0]];
  while (queue.length > 0) {
    const [kind, id] = queue.pop();
    if (kind === 's') {
      for (const t of adj.get(id)) {
        if (!seenS.has(t)) { seenS.add(t); queue.push(['s', t]); }
      }
      for (const b of (sToB.get(id) ?? [])) {
        if (!seenB.has(b)) { seenB.add(b); queue.push(['b', b]); }
      }
    } else {
      for (const t of (bToS.get(id) ?? [])) {
        if (!seenS.has(t)) { seenS.add(t); queue.push(['s', t]); }
      }
      for (const b of (bToB.get(id) ?? [])) {
        if (!seenB.has(b)) { seenB.add(b); queue.push(['b', b]); }
      }
    }
  }
  const scenes = [...seenS].sort((a, b) => a - b);
  assert.deepEqual(scenes, fix.scenes);
  assert.equal(scenes.length, 60);
  assert.equal(fix.bankCount, 95);
  assert.deepEqual(fix.endingScenesHit,
    [91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  assert.equal(fix.endingHitCount, 14);
  assert.equal(fix.endingTotal, 35);
});

test('rop4 entry edges: dead C-entries 368/369/376 have no static source', () => {
  const fix = read(path.join(FIXDIR, 'cbanks.json'));
  for (const bank of [368, 369, 376]) {
    const v = bank - 172;
    const sources = [];
    for (const rec of allBanks) {
      for (const h of scanOp(rec, 80)) {
        if (h.v === v) sources.push(`${rec.id}/F${h.chunk}`);
      }
    }
    assert.deepEqual(sources, [], `bank ${bank} (v${v}) must have no op80 source`);
  }
  assert.ok(fix.bankToScene[368] !== undefined && fix.bankToScene[369] !== undefined);
});
});

// --- tests/rop4-entryhalts.test.js ---
await __suiteDescribe("rop4-entryhalts", async () => {
/** GAME-PACK 4 (RoP4) entry halts: ops 49/94/102 open scenes 63/151/155.
 *
 * Owns: this file + tests/fixtures/rop4-entryhalts/. Reads (never writes):
 * src/game/rop4/*, tests/fixtures/rop4-scenario/. No browser. No src/ writes.
 *
 * The census split the game into 111 idle / 35 opcode walls / 3 entry halts /
 * 24 host-gated parks. An entry halt is worse than a wall: the scene fails
 * before anything is drawn. The three entry halts were op102 at scene 63,
 * op49 at scene 151 and op94 at scene 155 — all three fail-closed halts
 * naming their native case address. This job reverses the three cases from
 * `libroomofprey4.arm32` (widths READ from `src/packs/rop4/core/opcode.js`, never
 * re-derived) and proves each room opens.
 *
 * Native ground (Capstone re-decode, an address per semantic):
 * - op49 `InsertItem direct` — case @0x8b0b4 (width 1): `GetFuncByteToken(1)
 *   @0x874a4`, `ldrb r1,[evmgr+#0xd6]` (u8 item), `mov r5,#1` preset
 *   (@0x8b0cc), load `[0xb8obj]` and tail `bl Item::Store @0xa3b74`
 *   (@0x8b0d8), return via @0x8b004 with r5 = 1 = CONTINUE. The store is the
 *   SAME @0xa3b74 op48's caller @0x835f4 uses (first-free of the 16 +0x2e
 *   halfword slots; FindBlankSlot miss @0xa3b68 returns 0 = drop, `movmi
 *   r0,#0 @0xa3b9c`), and the return is discarded here too (r0 ignored —
 *   the @0x8361c `mov r0,r4` shape on op48's path). What op49 does NOT share
 *   is op48's wrapper: NO StopSkip (@0x7e72c) and NO popup tail
 *   (`b @0x95d6c @0x886fc` lives in SetItemScript 0x30 @0x886d0, which op49
 *   never enters — @0x95d6c callers binary-wide are
 *   @0x87df4/@0x87e98/@0x87f40/@0x886fc/@0x92b14). So a full bag drops AND
 *   continues (no park, no popup); TickMovie case 49 -> DEFAULT @0x86d30
 *   (release) is never even consulted. FULL-BAG DISCLOSURE: the brief's
 *   "full bag parks" sentence describes op48's settled wrapper path
 *   (@0x8361c discard + unconditional @0x886fc tail); op49's own case has no
 *   popup call and presets CONTINUE, so the port stores nothing and raises
 *   nothing on a full bag — the store edge matches, the park does not exist
 *   natively. Read back by cond 6 haveItem (@0x8bcb8 -> @0xa3d00 -> @0xa3c6c
 *   over the same slots): banked STATE through the committed model
 *   (`gainItem4` in `./inventory4.js`, the one owner of the held set).
 *   Corpus: 22 sites, item domain {8,9,15,48,57,63,101,111,134,135,142,154,
 *   161,170}; swap pairs with op47 (scene 151 F4 `47(111) 49(170)` / F34
 *   `47(170) 49(111)`).
 * - op94 screen effect — SetScreenEffect slot k=12 @0x88220 (op 94 = 82+12,
 *   width 1; case @0x8b2fc yields the skip flag, no StopSkip): `ldrb
 *   r1,[ev+#0xd6]`, subs/movne normalize to (u8t0 != 0), tail `b @0x803b4`,
 *   which loads the camera-side object and tails to @0xaace8(flag) — fanning
 *   to @0xa9778/@0xa972c/@0xaac78 (object+0x94 UI arms) and @0xbcb50
 *   (object+0xa4). Sole-call chain binary-wide. TickMovie case 94 ->
 *   DEFAULT @0x86d30 (pinned table entry @0x86c74): exact one-frame `yield`.
 *   READER SWEEP (whole-binary B/BL scan): the written object bytes are
 *   UI/render-side (tails to the @0x9ce6c/@0x9c6b8 UI dispatch, no evmgr
 *   latch/skip/counter cell and no gamedata bank immediate in any of the
 *   four callees); no cond body, no TickMovie arm besides its own DEFAULT,
 *   no switch bank reads the flag back. An effect, banked no pixel (the
 *   op93-free/op119 one-frame-yield precedent). Corpus: 20 sites, {0,1}.
 * - op102 camera effect — SetScreenEffect slot k=20 @0x880fc (op 102 = 82+20,
 *   width 2; case @0x8b2fc yields the skip flag, no StopSkip): u8(t0)/u8(t1)
 *   on the camera object `[ev+#0x98]`, tail `b @0xa75a8` (the slot's SOLE
 *   caller binary-wide). The callee no-ops while skipping (`bne @0xa75fc`),
 *   else stores `[cam+#0xbe] := 0, [cam+#0xc1] := 1, [cam+#0xed] := u8(t0),
 *   [cam+#0xbc] := 6*u8(t1)`. TickMovie case 102 -> @0x87194 (pinned table
 *   entry @0x86c94), the Camera::IsEffOn @0xa79c4 poll-park shared with
 *   op89/91/92/101/103 — whose only callers are the engine-internal
 *   TickMovie/MovieSkip arms (no cond, no bank reads the envelope back).
 *   Same DISCLOSED COLLAPSE as those five: record and CONTINUE. Corpus: 18
 *   sites, t0 {0,1}, t1 always 2.
 *
 * Park contracts (checked, not assumed): none of the three parks. op49
 * CONTINUES (r5 = 1); op94 takes the exact one-frame yield (TickMovie-94 is
 * DEFAULT, not op97's ProcEvt countdown / op81's bare hold / op41's route
 * park / op60's battle hold / op22's camera-busy); op102 collapses the
 * IsEffOn pacing exactly like its five siblings.
 *
 * Entry proof (driven over real scene data, drain loop advances
 * dialogue/showTitle and ticks the yield family; any other wait parks
 * honestly, any halt throws loudly):
 * - scene 63: entry completes and idles (op102 records and continues).
 * - scene 151: entry runs past op49 (item 161 banked, cond-6 readable) and
 *   through op117[1,66] to the shared host-dismissed `itemPopup` park (the
 *   op48/op114/op117 contract). History: at the 92-set the entry ended at
 *   the op117 wall (@0x8b3fc, chunk 0 offset 199); the greedy-head sibling
 *   has since landed op117, so the room opens one dismissal further.
 * - scene 155: entry completes past op94 and takes the op80 transition to
 *   scene 156, whose entry parks on the host-dismissed itemPopup (op114
 *   keyword 132 — the op48/op114 shared wait, skip releases).
 */


const dir = (p) => fileURLToPath(new URL(p, __TESTS_URL));
const scenarioFile = dir('./fixtures/rop4-scenario/scenario.json');
const fixFile = dir('./fixtures/rop4-entryhalts/entryhalts.json');
const FIX = JSON.parse(fs.readFileSync(fixFile, 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

/** Byte-walk the whole corpus (scenes + system banks) for one op's operands. */
function census(op) {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const out = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const args = [...b.subarray(i, i + n)];
        i += n;
        if (o === op) out.push(args);
      }
    }
  }
  return out;
}

/**
 * Drive a loaded room the way the browser drain does (dialogue/showTitle
 * advances, yield-family ticks). Returns `{ end, session }` where end is
 * `idle`, `park:<wait>`, or throws the VM halt. Never auto-answers selects,
 * routes, popups, battles or gameovers: those park honestly.
 */
function drive(session, limit = 5000, until = null) {
  let steps = 0;
  while (steps < limit) {
    steps += 1;
    if (until && until(session)) return { end: 'until', steps };
    const snap = session.snapshot();
    if (snap.error) {
      const err = new Error(String(snap.error.message ?? snap.error));
      err.cause = snap.error;
      throw err;
    }
    const wait = session.wait;
    if (wait === null || wait === undefined) {
      if (session.funcQueue.length === 0 && session.pendingMapId == null) {
        return { end: 'idle', steps };
      }
      session.tick();
      continue;
    }
    if (wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (wait === 'showTitle') { session.advanceShowTitle(); continue; }
    // `camera` is TIME-held, not player-held (H1 `camera-effect-ops-
    // collapse`): TickMovie @0x87194 pumps ProcCamera while IsEffOn reads
    // 1 — the drain's tick loop stands in for the frame pump exactly like
    // the yield family (the boot.js runToIdle arm H1 asked H3 for).
    if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
      session.tick();
      continue;
    }
    return { end: `park:${wait}`, steps };
  }
  throw new Error(`drive: step limit ${limit} hit at map ${session.mapId} wait ${session.wait}`);
}

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

test('rop4 entryhalts: native case addresses + widths, all three run', () => {
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(49), 0x8b0b4); // InsertItem direct (Item::Store + CONTINUE)
  assert.equal(at(94), 0x8b2fc); // SetScreenEffect k=12 (one-frame yield)
  assert.equal(at(102), 0x8b2fc); // SetScreenEffect k=20 (IsEffOn collapse)
  assert.deepEqual(
    [FUNCTION_WIDTHS_ROP4[49], FUNCTION_WIDTHS_ROP4[94], FUNCTION_WIDTHS_ROP4[102]],
    [FIX.ops[49].width, FIX.ops[94].width, FIX.ops[102].width],
  );
  assert.deepEqual(
    [at(49).toString(16), at(94).toString(16), at(102).toString(16)].map((a) => `0x${a}`),
    [FIX.ops[49].case, FIX.ops[94].case, FIX.ops[102].case],
  );
  for (const op of [49, 94, 102]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op ${op} runs after the diff lands`);
  }
});

test('rop4 entryhalts: corpus census reproduces live (22/20/18 sites + domains)', () => {
  for (const op of [49, 94, 102]) {
    const live = census(op);
    assert.equal(live.length, FIX.ops[op].sites, `op ${op} site count`);
    assert.ok(live.every((a) => a.length === FIX.ops[op].width), `op ${op} width`);
    const liveDom = [...new Set(live.map((a) => a.join(',')))].sort((x, y) => Number(x.split(',')[0]) - Number(y.split(',')[0]) || (x < y ? -1 : x > y ? 1 : 0)).map((k) => k.split(',').map(Number));
    assert.deepEqual(liveDom, FIX.ops[op].domains, `op ${op} operand domain`);
  }
});

test('rop4 entryhalts: op49 banks the item (cond-6 readable) and continues', () => {
  // `31 a1` = op49 item 161 (the scene-151 F0 site). Native @0x8b0b4 stores
  // via Item::Store @0xa3b74 and returns r5 = 1 (CONTINUE): no popup, no
  // StopSkip, no park — the op48 wrapper tail is not on this path.
  const session = freshSession([synthMap(900, '31a1')]);
  session.enterMap(900);
  assert.equal(session.snapshot().wait, null, 'op49 continues (no wait)');
  assert.equal(session.snapshot().error ?? null, null);
  const fx = session.effects.find((e) => e.opcode === 49);
  assert.deepEqual([fx.type, fx.item, fx.slot, fx.banked, fx.via],
    ['itemGet', 161, 0, true, 'InsertItemDirect']);
  // READER check: cond 6 haveItem(161) reads the banked cell back.
  assert.equal(session.evaluateCondition({ code: 6, operands: [161], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 6, operands: [162], offset: 0 }, 0), false);
});

test('rop4 entryhalts: op49 on a full bag drops the write and still continues', () => {
  // The store return is discarded (the @0x8361c shape on op48's path, r0
  // ignored here): FindBlankSlot miss stores nothing. No popup tail exists
  // on op49's case, so the port raises nothing — full-bag stores nothing
  // and continues (disclosed against the brief's op48-wrapper sentence).
  const session = freshSession([synthMap(901, '31a1')]);
  for (let id = 1; id <= 16; id += 1) session.game.itemSlots.push(id);
  session.enterMap(901);
  assert.equal(session.snapshot().wait, null, 'full-bag op49 continues (no park)');
  assert.equal(session.game.itemSlots.length, 16, 'full bag stores nothing');
  const fx = session.effects.find((e) => e.opcode === 49);
  assert.deepEqual([fx.item, fx.slot, fx.banked], [161, -1, false]);
  assert.equal(session.evaluateCondition({ code: 6, operands: [161], offset: 0 }, 0), false);
});

test('rop4 entryhalts: op94 records the flag and yields exactly one frame', () => {
  // `5e 01` = op94 flag 1 (the scene-155 F0 site). Native case @0x8b2fc
  // yields the skip flag; TickMovie-94 is DEFAULT @0x86d30 (release).
  const session = freshSession([synthMap(902, '5e01')]);
  session.enterMap(902);
  assert.equal(session.snapshot().wait, 'yield', 'op94 yields one frame');
  const fx = session.effects.find((e) => e.opcode === 94);
  assert.deepEqual([fx.type, fx.flag, fx.via], ['screenEffect', true, 'op94fx']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op94');
});

test('rop4 entryhalts: op94 flag-0 arm records false; skipping keeps pumping', () => {
  const off = freshSession([synthMap(903, '5e00')]);
  off.enterMap(903);
  assert.equal(off.snapshot().wait, 'yield');
  assert.equal(off.effects.find((e) => e.opcode === 94).flag, false);
  off.tick();
  assert.equal(off.snapshot().wait, null);
  // No StopSkip on the slot: while skipping the case yields r5 = 1, and the
  // TickMovie-entry bypass releases — the port keeps pumping (op93-free
  // precedent). The @0xaace8 effect itself has no skip guard, so it applies.
  // (Skipping is staged mid-run: enterMap clears it, so F0 is inert and F1
  // carries the op, dispatched after the host starts skipping.)
  const skipMap = {
    id: 904, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '5e01' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const skip = freshSession([skipMap]);
  skip.enterMap(904);
  skip.skipping = true;
  skip.funcQueue.push({ id: 1, pc: 0, instructions: skip.decodeFunction(skip.mapsById.get(904), 1) });
  skip.pump();
  assert.equal(skip.snapshot().wait, null, 'skipping op94 keeps pumping');
});

test('rop4 entryhalts: op102 arms the shake-move ramp and parks on IsEffOn', () => {
  // `66 00 02` = op102(0,2) (the scene-63 F0 site). Native case @0x8b2fc
  // yields the skip flag; TickMovie-102 -> @0x87194 — H1 models the park:
  // SetEffShakeMove @0xa75a8 (non-skip ONLY) arms state 17 with
  // [+0xbc] := 6*2 = 12 (@0xa75e0-0xe4), axis [+0xed] := t0; the pump
  // (@0xa8714) lands the @0xe6c68 pattern byte per frame and the shared
  // countdown @0xa8770 terminates (offsets snap to 0 + effOff).
  const session = freshSession([synthMap(905, '660002')]);
  session.enterMap(905);
  assert.equal(session.snapshot().wait, 'camera', 'op102 parks on IsEffOn (the collapse is gone)');
  assert.deepEqual(
    [session.game.cameraFx4.state, session.game.cameraFx4.count, session.game.cameraFx4.axis, session.game.cameraFx4.effOn],
    [17, 12, 0, 1], 'state 0x11, 6*t1 frames, axis t0');
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 20) { session.tick(); frames += 1; }
  assert.equal(session.snapshot().wait, null, `the ramp drains (${frames} frames)`);
  assert.deepEqual([session.game.cameraFx4.shakeX, session.game.cameraFx4.shakeY], [0, 0], 'terminus snaps both offsets @0xa8788-9c');
  const fx = session.effects.find((e) => e.opcode === 102);
  assert.deepEqual([fx.type, fx.a, fx.b, fx.applied, fx.via],
    ['screenEffect', 0, 2, true, 'op102fx']);
});

test('rop4 entryhalts: op102 second arm records; skipping skips the write', () => {
  const second = freshSession([synthMap(906, '660102')]);
  second.enterMap(906);
  assert.deepEqual(
    [second.effects.find((e) => e.opcode === 102).a, second.snapshot().wait],
    [1, 'camera'], 'axis t0=1 arms the X-axis walk and parks the same');
  // The @0xa75a8 envelope no-ops while skipping (`bne @0xa75fc`): record the
  // order, mark unapplied, keep pumping. (Staged mid-run like op94 above:
  // enterMap clears skipping, so F0 is inert and F1 carries the op.)
  const skipMap = {
    id: 907, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '660002' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const skip = freshSession([skipMap]);
  skip.enterMap(907);
  skip.skipping = true;
  skip.funcQueue.push({ id: 1, pc: 0, instructions: skip.decodeFunction(skip.mapsById.get(907), 1) });
  skip.pump();
  assert.equal(skip.snapshot().wait, null);
  assert.equal(skip.effects.find((e) => e.opcode === 102).applied, false);
});

test('rop4 entryhalts: scene 63 entry completes and idles', () => {
  const scenario = loadScenario();
  const session = freshSession([sceneMap(scenario.byScene.get(63))]);
  session.loadMap(63);
  const { end } = drive(session);
  assert.equal(end, 'idle', 'scene-63 entry completes (no halt, no park)');
  assert.equal(session.mapId, 63);
  assert.equal(session.snapshot().error ?? null, null);
  const fx = session.effects.find((e) => e.opcode === 102);
  assert.deepEqual([fx.a, fx.b, fx.applied, fx.via], [0, 2, true, 'op102fx']);
});

test('rop4 entryhalts: scene 151 entry runs past op49 and through the op117 / op114 card ops to idle', () => {
  // Entry history: with only op49 landed the entry ran to the op117 wall (@0x8b3fc, chunk 0 offset 199); the greedy-head sibling then
  // landed op116/op117 and the entry parked on a host-dismissed `itemPopup` wait. [rop4-parity-ui] That park was non-native: the card
  // ops (SetSwitch tails SetCollectPopup @0x87df4 / @0x87f40) queue a free-running GameFrame card and yield one frame - TickMovie
  // @0x871ec polls EvtPopup::IsEvtPopup @0x7e904, which no switch op satisfies (tests/popup-acquisition-faithful.test.js). The entry
  // now runs to the end and idles with four cards queued. This test owns the op49 half (item banked, cond-6 readable).
  const scenario = loadScenario();
  const session = freshSession([sceneMap(scenario.byScene.get(151))]);
  session.loadMap(151);
  const { end } = drive(session);
  assert.equal(end, 'idle', 'scene-151 entry runs to idle');
  assert.equal(session.mapId, 151);
  // The entry halt is gone PAST op49: item 161 banked at slot 0, cond-6 readable.
  const fx = session.effects.find((e) => e.opcode === 49);
  assert.deepEqual([fx.item, fx.slot, fx.banked, fx.via],
    [161, 0, true, 'InsertItemDirect']);
  assert.equal(session.evaluateCondition({ code: 6, operands: [161], offset: 0 }, 0), true);
  // …and past op117: its effect ran on this entry (bank shape owned elsewhere) and queued its card.
  const fx117 = session.effects.find((e) => e.opcode === 117);
  assert.ok(fx117, 'op117 ran on the scene-151 entry');
  assert.deepEqual(session.collectPopups4, FIX.entries[151].cards, 'the op117 / op114 cards the entry queued (kind, id)');
  assert.equal(end, FIX.entries[151].result, 'fixture carries the live end');
});
test('rop4 entryhalts: scene 155 entry completes past op94 into scene 156', () => {
  const scenario = loadScenario();
  const session = freshSession([
    sceneMap(scenario.byScene.get(155)),
    sceneMap(scenario.byScene.get(156)),
  ]);
  session.loadMap(155);
  // 155's own entry completes (op80 transition armed + consumed); 156's entry raises op114 keyword 132's card ([rop4-parity-ui]: queued,
  // never a park - see the 151 test) and goes on to its own next transition (157, not part of this two-map session): stop at the card.
  const { end } = drive(session, 5000, (s) => s.effects.some((e) => e.mapId === 156 && e.opcode === 114));
  assert.equal(end, 'until');
  assert.equal(session.mapId, 156, 'scene-155 entry transits to 156');
  assert.equal(session.pendingMapId ?? null, null);
  const fx94 = session.effects.find((e) => e.opcode === 94);
  assert.deepEqual([fx94.flag, fx94.via], [true, 'op94fx']);
  const fx114 = session.effects.find((e) => e.mapId === 156 && e.opcode === 114);
  assert.deepEqual([fx114.id, fx114.popupFired, fx114.via], [132, true, 'SetSwitch72']);
  assert.deepEqual(session.collectPopups4.at(-1), { kind: 2, id: 132 }, 'the keyword card is queued (SetCollectPopup(2, 132))');
});
});
