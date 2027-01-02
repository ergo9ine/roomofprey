// Consolidated unit suite (7 source files): tests/unit/rop3/rop3-native-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import * as EVF from '../../../src/packs/rop3/domain/event-effects.js';
import { battle, createMiniGame, describeSlot, dialCell, FAIL_SWITCH, GRASP_ARRAY, graspRealImgIdx, KEY, miniFrame, miniKeyPressed, miniKeyReleased, miniTouch, POPUP, PUZ_GROUP, PUZ_UNIT, renderMiniGame, ROP3_MINIGAME_TABLE, SLOT_TABLE, stepMiniGame, SUC_SWITCH, UNIT_GROUP } from '../../../src/packs/rop3/domain/minigames/index.js';
import { ANALOG_SELX, ANALOG_X, ANALOG_Y, DAY, DIGIT_X, DIGIT_Y, MONTH_X, MONTH_Y } from '../../../src/packs/rop3/domain/minigames/native.js';
import { applyMiniPointer, MINI_ACT_BASE, pointTimePressKey, SLOT_STU_PAGES, stuPagesForSlot } from '../../../src/packs/rop3/application/minigames/touch.js';
import { createRoP3NetGlobals, ROP3_CASH_PRICE, ROP3_COMMON_FRAME_BYTES, ROP3_RANK_FRAME_BYTES, rop3ApplyCashSwitch, rop3Atoi, rop3BuyComp, rop3CommonOnReceive, rop3CommonWriteOutcome, rop3DecodeRank, rop3DspLibCB, rop3DspResult, rop3EncryptRankParam, rop3InsertItem, rop3JavaByteToInt32, rop3MtxResult, rop3NetInitGlobal, rop3NetLibCB, rop3RankOnReceive, rop3SendCommon, rop3SendRank, rop3SetMyData, rop3SetOpenSurvey, rop3SetRankType, rop3SetServerType, rop3SurveyAnswerFor } from '../../../src/packs/rop3/application/net-packet-codec.js';
import * as PAR from '../../../src/packs/rop3/domain/particles.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { createRoP3MapFx, getSwitchEventRop3, MAP_SHAKE_PATTERN_ROP3, ROP3_SAVE_BANK_WIDTHS, roP3AnalogKeyFromRng } from '../../../src/packs/rop3/domain/state.js';
import { ROP3_FUNCTION_ROUTES, ROP3_SKIP_STOP_OPS, RoP3GameSession, rop3RealCharImgIdx, rop3ScreenEffectFrames } from '../../../src/packs/rop3/application/vm.js';
import * as W3 from '../../../src/packs/rop3/domain/world.js';
import { describeRoP3AcquireDraw, ROP3_ACQUIRE } from '../../../src/packs/rop3/presentation/render/acquire.js';
import { collMainTapOutcome, describeEndingGalleryDraw, endDscTapOutcome, endingTapOutcome, endingWindow, ROP3_COLLMAIN, ROP3_COLLMAIN_ROUTES, ROP3_ENDDSC, ROP3_ENDING_MENU } from '../../../src/packs/rop3/presentation/render/collection.js';
import { mapFxHidesRoom, paintBgiLayer, paintMapFxOverlay, paintWorldCursor, planMapFxOverlays, planWorldCursor } from '../../../src/packs/rop3/presentation/render/effects.js';
import { ROP3_NATIVE_METRICS } from '../../../src/packs/rop3/presentation/render/font.js';
import { ROP3_HUD_ACT_TO_KEY, ROP3_HUD_KEY_SEMANTICS } from '../../../src/packs/rop3/presentation/render/hud.js';
import { describeRoP3MinigameDraw, paintRoP3Minigame, validateRoP3MinigameArt } from '../../../src/packs/rop3/presentation/render/minigame.js';
import { describeRoP3KeywordNative, nbKeywordOpen, rop3TextByteLen } from '../../../src/packs/rop3/presentation/render/notebook.js';
import { charInfoTapOutcome, charPercentXY, charTapOutcome, describeCharDraw, describeCharInfoDraw, describeMissionDraw, miniMapTapOutcome, missionKeyOutcome, missionPercentXY, missionTapOutcome, missionWindow, paintCharInfoPlan, ROP3_CHAR_ACTS, ROP3_CHAR_MENU, ROP3_LEAF_PAGE_TABLE, ROP3_MINIMAP, ROP3_MISSION } from '../../../src/packs/rop3/presentation/render/secondary.js';
import { getMaxFrame3, parseSpriteRecord3 } from '../../../src/packs/rop3/presentation/render/sprite.js';
import { DIALOGUE_MAX_LINES as P3_ML, DIALOGUE_WIDTH as P3_W, layoutRoP3Text, LINE_HEIGHT as P3_LH, ROP3_BATTLE_WRAP_WIDTH, ROP3_DIALOGUE_LINES_PER_OP, ROP3_TEXTBOX_MARKER, ROP3_TEXTBOX_SHEET, ROP3_WRAP_SUB, rop3BattleWrapWidth, rop3DialogueLinesPerPage, rop3Mode0WrapWidth, rop3Mode2WrapWidth, rop3Mode4WrapWidth, rop3Mode9aWrapWidth, rop3WrapWidthForDialogue, tokenizeRoP3 } from '../../../src/packs/rop3/presentation/render/text.js';
import { parObjNames } from '../../../src/packs/rop3/domain/data/sprites.js';
import { isRoP3SkipPoint, rop3SkipZone } from '../../../src/packs/rop3/adapters/state.js';
import { createRoP3NetAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createRoP3OfflineService, createRoP3RankingStore, ROP3_OFFLINE_POLICY } from '../../../src/packs/rop3/presentation/ui/offline-service.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { alphaFraction, assertAlphaPct } from '../../../src/platform/primitives/alpha-domains.js';
import { STANDARD_TEXT } from '../../../src/platform/classic/scene.js';
import { drainToBoundary, frame as __imp_0_frame, loadWorld, newSession, ROP3_TRIGGER_OKKEY } from '../../fixtures/rop3-routes/lib.mjs';
import { changedBox, fillUniform, LCD_H, LCD_W, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-audit-G1-vm.test.js ---
await __suiteDescribe("rop3-audit-G1-vm", async () => {
/** PACK-3 AUDIT JOB P3-G1 — the script VM: screen effects painted and waited for,
 *  door / object banks written, the dial key generated.
 *
 *  Proves each CONFIRMED audit id by STATE (the VM) or PIXELS (the render lane),
 *  re-derived against `guest3.arm32`. No image is ever viewed: only pixel buffers,
 *  hashes, counts and declared geometry. Record: .analysis/rop3/audit/G1-vm.md.
 *
 *  Native citations (this session's re-derivation): MiniGame_Ana_CreateNumber
 *  @0x7a194, GameData_setSwitchDoor @0x4d3b4 (bit switch @0x4c6a4, `set iff
 *  value==1` @0x4c6b4), Objects_setDoorState @0x84c4c (state = rsbs/movlo
 *  max(1-b1,0) @0x45848), Objects_setShow @0x45754 (kind switch 1/4/5 only,
 *  pop @0x457a4), Objects_setMotion @0x457a8 (kind3 -> setSwitchNorObj
 *  @0x4d0d0 2-bit), TimeLine_setTimeLineData @0x522d8, Map_procCamera @0x768f8,
 *  Map_setFadeInOUt @0x71eec, Map_SetEffCoverIn @0x7417c, Map_setMapDelete
 *  @0x71eb0, MAP_SHAKE_PATTERN @0xa02e8, tickMovie @0x49d7c class (b)/(h)
 *  ramps. Bank addressing: Map_getMapFileIdx @0x72620 (id>99 -> id%100),
 *  getMapSwitchDoor/Top/Par/Zone/Nor @0x4d390/@0x4d148/@0x4d25c/@0x4d2f4/
 *  @0x4d0ac (x10/x10/x5/x22/x20 + cmp #0x36 subgt #0x2d), entry replay
 *  GameData_setDoorObjectExist @0x4e9c8 + setDoorObjectIdx @0x4ea54 (both
 *  bl'd from Map_loadMap +0xfc/+0xf8), new-game 0xFF fills in
 *  GameData_initDGameData @0x4d9f0..@0x4da40.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const s8 = (v) => (v > 127 ? v - 256 : v);

function contentEndSections() {
  const f = path.join(ROOT, 'public/assets3/content.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).endings.map((r) => r.section) : null;
}
function mkMap(id, doors = [], roomId = undefined) {
  return {
    id, imageId: 0, doors, ...(roomId === undefined ? {} : { roomId }),
    // count 0 -> enterMap takes the _enterEmptyScene release path (rebuilds
    // game.doors from `doors`, no entry dispatch, no condition decode).
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
    objects: { top: [], bottom: [], default: [] },
    sprites: [], imageResources: [],
  };
}
const door = () => ({ x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 0, unconfigured: false });
function session(extraMaps = [], rng) {
  return new RoP3GameSession({
    maps: [mkMap(0, [door(), door(), door(), door(), door()]), mkMap(105, [door(), door()]), ...extraMaps],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: contentEndSections(), rng,
  });
}
/** Execute one opcode with operands directly (bypasses decode). */
function execOne(g, op, operands) {
  const entry = { id: 0, pc: 0, instructions: [] };
  return g.execute(entry, { opcode: op, operands, offset: 0 });
}
const rgbaAt = (px, x, y) => pixelAt(px, LCD_W, x, y);

/* ============================ ana-random-key ============================ */

test('P3-G1 ana: a synthetic UM_Rand reproduces the native @0x7a194 ranges + distinctness', () => {
  // move-back-means: this once pinned [0,1,2,0] from an all-low-bound stream —
  // but the k3 scan @0x7a298..0x7a308 rejects a k3 equal to k0, k1 OR k2
  // (Unicorn-proven over 600 native runs in rop3-parity-minigames), so a
  // constant stream never terminates natively. Scripted draws instead:
  const draws = [0, 1, 0, 3]; let at = 0;
  const key = roP3AnalogKeyFromRng(() => draws[at++]);
  // k0=0, k1=1, forced k2 (b0=0,k1=1) = 2, k3 = UM_Rand(0,8) -> 0 = k0 -> re-roll 3.
  assert.deepEqual(key, [0, 1, 2, 3], 'the flip table (k0=0,k1=1) -> k2=2; k3 re-rolled off k0');
  assert.equal(at, 4);
  for (let seed = 0; seed < 400; seed += 1) {
    let x = seed + 7;
    const rng = (lo, hi) => { x = (x * 1103515245 + 12345) & 0x7fffffff; return lo + (x % (hi - lo + 1)); };
    const k = roP3AnalogKeyFromRng(rng);
    assert.equal(k.length, 4, 'four digits');
    assert.ok(k.every((d) => Number.isInteger(d) && d >= 0 && d <= 9), `digits in 0..9 (${k.join(',')})`);
    assert.ok(k[0] === 0 || k[0] === 1, 'k0 = UM_Rand(0,1)');
    if (k[0] === 1) assert.ok(k[1] === 0 || k[1] === 2, `k1 flip table for k0=1 (${k.join(',')})`);
    else assert.ok(k[1] >= 1 && k[1] <= 9, 'k1 = UM_Rand(1,9) for k0=0');
    assert.notEqual(k[2], k[1], 'k2 distinct from k1 (rejection @0x7a340)');
    assert.ok(k[3] !== k[0] && k[3] !== k[1] && k[3] !== k[2], `k3 distinct from k0..k2 (${k.join(',')})`);
  }
});

test('P3-G1 ana: startNewGame generates the dial key (GameData_initDGameData @0x4d8b0)', () => {
  const g = session();
  g.startNewGame({ route: 0 });
  const k = g.game.analogKey0;
  assert.equal(k.length, 4, 'analogKey0 is four bytes');
  assert.ok(!(k[0] === 0 && k[1] === 0 && k[2] === 0 && k[3] === 0),
    `the key is generated, not the zero-fill the bug shipped (${k.join(',')})`);
});

test('P3-G1 ana: op96 id-50 value-1 re-generates the key (the setSwitchEvent tail @0x4ef6c)', () => {
  const g = session();
  g.enterMap(0);
  const before = [...g.game.analogKey0];
  g.game.analogKey0 = [0, 0, 0, 0]; // simulate the old zero-fill state
  execOne(g, 96, [50, 0, 1]); // setSwitchEvent(50, 1)
  const after = g.game.analogKey0;
  assert.notDeepEqual(after, [0, 0, 0, 0], 'op96[50,1] regenerated the key');
  assert.ok(after.every((d) => d >= 0 && d <= 9), 'digits valid');
  // id 50 value 0 must NOT regenerate
  g.game.analogKey0 = [5, 0, 0, 0];
  execOne(g, 96, [50, 0, 0]);
  assert.deepEqual(g.game.analogKey0, [5, 0, 0, 0], 'value!=1 leaves the key');
  void before;
});

/* ============================ skip-stop-list-too-broad ============================ */

test('P3-G1 skip: ROP3_SKIP_STOP_OPS is the native stopSkip census (11), not the 19-op over-broad list', () => {
  assert.deepEqual([...ROP3_SKIP_STOP_OPS], [16, 18, 29, 30, 35, 72, 79, 87, 88, 89, 90]);
  for (const op of [63, 64, 65, 66, 67, 68, 70, 73, 75, 76, 77, 78, 80, 81, 82, 83, 84, 85, 86]) {
    assert.ok(!ROP3_SKIP_STOP_OPS.includes(op), `screen-effect op${op} keeps skipping (native @0x4ae34 arm has no stopSkip)`);
  }
  assert.ok(ROP3_SKIP_STOP_OPS.includes(79), 'op79 stays (unconditional @0x4b480)');
});

test('P3-G1 skip: an effect op during fast-forward does NOT clear skipping; op79 does', () => {
  const g = session();
  g.enterMap(0);
  g.skipping = true;
  execOne(g, 80, [1, 0, 0, 0, 0, 50, 0, 5]); // pTone
  assert.equal(g.skipping, true, 'op80 keeps the fast-forward');
  g.skipping = true;
  execOne(g, 79, []); // pinLight -> stopSkip
  assert.equal(g.skipping, false, 'op79 ends the fast-forward');
});

test('P3-G1 skip-drain: op72 clearing skip + parking the ramp survives the base drain', () => {
  const g = session();
  g.enterMap(0);
  g.skipping = true;
  g.dialogue = { id: 0, text: '', reveal: 0 }; // the base dialogue leg will discard it
  g.wait = 'dialogue';
  g.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 72, operands: [1, 0, 20], offset: 0 }] }];
  // base tickSkipping pumps op72 (its inline skip-byte clear @0x4af34 ends the
  // fast-forward) and the SAME execute parks the 20-frame fade ramp on screenFx;
  // the loop then bails to tickNormal() (vm.js:558 `if (!this.skipping) return
  // this.tickNormal()`) — without the RoP3 arm the base halts on
  // `unknown wait kind screenFx` (the pack-3 lane case rop3-mobile-softkey-menu-skip).
  assert.doesNotThrow(() => { g.tick(); }, 'the base drain must not halt on the parked screenFx');
  assert.equal(g.error, null, 'no seam halt');
  assert.equal(g.skipping, false, 'op72 cleared the skip flag @0x4af34');
  assert.equal(g.wait, 'screenFx', 'the parked ramp survives the bail');
  // [rop3-parity-room] the park is the native tickMovie map class (world3
  // poll, @0x49fc4: Map_isEffOn -> Map_procCamera, BUSY), not a frame count.
  assert.equal(g.screenFx.world3, true, 'parked on the Map_isEffOn class');
  let ticks = 0;
  while (g.wait === 'screenFx' && ticks < 60) { g.tick(); ticks += 1; }
  assert.notEqual(g.wait, 'screenFx', 'the fade ramp ends (+0xe1 = 5 per frame, the +0xe2 stop @0x7678c)');
  assert.equal(W3.rop3WorldView(g.world3).mapDelete, 1, 'the on terminal lands +0xcc (@0x76c1c)');
});

/* ============================ routes-op40 naming + ptone relabel ============================ */
test('P3-G1 routes: op40 names the real callees (Objects_setDoorState + GameData_setSwitchDoor)', () => {
  assert.match(ROP3_FUNCTION_ROUTES[40].callee, /Objects_setDoorState @0x84c4c/);
  assert.match(ROP3_FUNCTION_ROUTES[40].callee, /GameData_setSwitchDoor @0x4d3b4/);
  assert.ok(!/UNNAMED/.test(ROP3_FUNCTION_ROUTES[40].callee), 'the stale UNNAMED is gone');
});

test('P3-G1 ptone: op67 is a single ramp {from,to,steps}, not an RGB delta', () => {
  const g = session();
  g.enterMap(0);
  g.effects.length = 0;
  execOne(g, 67, [70, 100, 5]); // changeSTone 70->100 in 20 frames
  const e = g.effects.find((x) => x.type === 'sToneChange');
  assert.ok(e, 'the op67 journal carries sToneChange');
  assert.deepEqual({ from: e.from, to: e.to, steps: e.steps }, { from: 70, to: 100, steps: 5 });
  assert.ok(!('r' in e) && !('g' in e) && !('b' in e), 'no RGB delta fields');
});

/* ============================ map-effect-waits-undermodelled ============================ */

test('P3-G1 waits: rop3ScreenEffectFrames returns the native ramp lengths', () => {
  assert.equal(rop3ScreenEffectFrames(70, [0, 1, 5]), 5, 'cover-in pct=5 -> 5 frames');
  assert.equal(rop3ScreenEffectFrames(73, [8, 1]), 8, 'flash count=8 -> 8 frames');
  assert.equal(rop3ScreenEffectFrames(80, [1, 0, 0, 0, 0, 50, 0, 1]), 100, 'pTone b=1 -> 100 frames (5 s)');
  assert.equal(rop3ScreenEffectFrames(80, [1, 0, 0, 0, 0, 50, 0, 5]), 20, 'pTone b=5 -> 20 frames');
  assert.equal(rop3ScreenEffectFrames(83, [1, 0, 0, 0, 0, 50, 0, 10]), 10, 'sTone b=10 -> 10 frames');
  assert.equal(rop3ScreenEffectFrames(67, [70, 100, 5]), 20, 'changeSTone steps=5 -> 20 frames');
  assert.equal(rop3ScreenEffectFrames(66, [70, 85, 5]), 20, 'changePTone (dead) still models 20');
});

test('P3-G1 waits: a pTone (op80) parks on the +0x5b8 latch until EventMgr_procEvt ends the ramp', () => {
  // [rop3-parity-room] native (tests/rop3-parity-room-evtfx.test.js, Unicorn):
  // EventMgr_setPTone @0x40ed4 counts b frames on +0x5b9 (step a/b), NOT the
  // old invented 100/b; tickMovie @0x4a008 holds while +0x5b8, procEvt each
  // frame, and the frame after the terminal releases. a=100, b=10: 10 ramp
  // frames + the terminal + the release = 12 ticks.
  const g = session();
  g.enterMap(0);
  g.game.doors = [];
  const r = execOne(g, 80, [1, 0, 0, 0, 0, 100, 0, 10]); // on, a=100, b=10
  assert.equal(r, 0, 'the op yields (interpreter parked)');
  assert.equal(g.wait, 'screenFx', 'parks on screenFx');
  let ticks = 0;
  const alphas = [];
  while (g.wait === 'screenFx' && ticks < 200) { g.tick(); ticks += 1; alphas.push(g.evtFx.r8(0x5b1)); }
  assert.equal(ticks, 12, `the interpreter held for the whole native ramp (${ticks} ticks)`);
  assert.deepEqual(alphas.slice(0, 10), [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 'step a/b = 10 per frame');
});

test('P3-G1 waits: the ramp BUSY latch blocks the world (no idle published mid-fade)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 72, [1, 0, 20]); // fade, b=20 -> 20 frames
  assert.equal(g.wait, 'screenFx');
  for (let i = 0; i < 10; i += 1) g.tick();
  const snap = g.snapshot();
  assert.notEqual(snap.wait, null, 'still BUSY at 10/20 frames — world input is locked');
});

/* ============================ fx-visuals painting (state + pixels) ============================ */

function fxWith(mut) {
  const fx = createRoP3MapFx();
  mut(fx);
  return fx;
}

test('P3-G1 fx: the covered terminal hides the room and paints full black', () => {
  const fx = fxWith((f) => { f.covered = 1; });
  assert.equal(mapFxHidesRoom(fx), true, 'covered hides the room image');
  const ops = planMapFxOverlays(fx, { lcdW: LCD_W, lcdH: LCD_H });
  assert.ok(ops.some((o) => o.kind === 'covered' && o.alpha01 === 1), 'a full-black cover overlay');
  const c = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(c.ctx, LCD_W, LCD_H, 'rgb(80,120,40)');
  for (const op of ops) paintMapFxOverlay(c.ctx, op, LCD_W, LCD_H);
  assert.deepEqual(rgbaAt(c.px, 120, 200), [0, 0, 0, 255], 'covered frame is black at the centre');
});

test('P3-G1 fx: a mid-ramp cover-in is a partial black (monotonic progress)', () => {
  const fx = fxWith((f) => { f.state = 6; f.count = 10; f.coverProgress = 5; });
  const ops = planMapFxOverlays(fx, { lcdW: LCD_W, lcdH: LCD_H });
  const cover = ops.find((o) => o.kind === 'cover');
  assert.ok(cover && Math.abs(cover.alpha01 - 0.5) < 1e-6, `mid-ramp alpha ~0.5 (${cover?.alpha01})`);
  const c = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(c.ctx, LCD_W, LCD_H, 'rgb(200,200,200)');
  for (const op of ops) paintMapFxOverlay(c.ctx, op, LCD_W, LCD_H);
  const mid = rgbaAt(c.px, 120, 200);
  assert.ok(mid[0] > 60 && mid[0] < 140, `a dimmed grey mid-ramp (${mid})`);
});

test('P3-G1 fx: the cover terminals keep the BINARY polarity (out->+0x76=1, in->0)', () => {
  // Map_SetEffCoverOut @0x74238 arms state 5, its procCamera terminal writes
  // +0x76=1 (@0x7699c-@0x769b0) -> room hidden (Map_drawMap @0x75298 returns);
  // Map_SetEffCoverIn @0x7417c arms state 6 and ENDS +0x76=0 (reveal).
  const g = session();
  g.enterMap(0);
  const v = () => W3.rop3WorldView(g.world3);
  execOne(g, 70, [1, 0, 3]); // cover-OUT, 3 frames
  assert.equal(v().cameraState, 5);
  assert.equal(v().covered, 0, 'out does not touch +0x76 at arm time');
  for (let i = 0; i < 4; i += 1) W3.mapProcCamera(g.world3);
  assert.equal(v().covered, 1, 'the OUT ramp ends COVERED (black)');
  execOne(g, 70, [0, 0, 3]); // cover-IN (reveal), 3 frames
  assert.equal(v().covered, 0, 'the IN arm clears +0x76 immediately (@0x741a8)');
  for (let i = 0; i < 4; i += 1) W3.mapProcCamera(g.world3);
  assert.equal(v().covered, 0, 'the IN ramp stays visible');
});

test('P3-G1 fx: skip arms land the terminals without a ramp (@0x741ac/@0x74254/@0x71f34)', () => {
  const g = session();
  g.enterMap(0);
  g.skipping = true;
  const v = () => W3.rop3WorldView(g.world3);
  execOne(g, 70, [1, 0, 30]); // cover-out while skipping -> +0x76=1 instantly, no arm
  assert.equal(v().covered, 1);
  assert.equal(v().cameraState, 0, 'the skip arm never sets the camera state');
  execOne(g, 70, [0, 0, 30]); // cover-in while skipping -> +0x76=0, no arm
  assert.equal(v().covered, 0);
  // op72 is the ONE effect op whose arm CLEARS the skip byte BEFORE the
  // setter runs (@0x4af2c-@0x4af34: `movne r2,#0; strbne r2,[em,#0x17]` then
  // bl 0x451ec), so a fast-forwarded fade ALWAYS takes the full-ramp arm and
  // the fast-forward ENDS there (stop-list membership). The setter's own
  // @0x71f34 skip branch is unreachable from op72 — modelled defensively only.
  execOne(g, 72, [1, 0, 20]); // fade while skipping -> skipping=false, ramp armed
  assert.equal(g.skipping, false, 'op72 stopSkips BEFORE arming (native order)');
  assert.equal(v().cameraState, 16, 'the fade ramp runs to its terminal, no snap');
  assert.equal(v().mapDelete, 0, 'the skip snap must NOT short-circuit the ramp');
});

test('P3-G1 fx: the fade ramp walks (100-level)/100 and the terminal lands on mapDelete', () => {
  const g = session();
  g.enterMap(0);
  // [rop3-parity-room] native ramp: +0xe1 = -(100/4) = -25 per procCamera
  // frame from 100 (@0x71f58); the drawMap fill is DM_FillRectAlphaRGB at
  // pct 100-level (@0x75cec); the ramp ends when the level falls below the
  // +0xe2 stop byte (0, @0x7678c), landing +0xcc = the +0xe4 on byte.
  execOne(g, 72, [1, 0, 4]);
  const v = () => W3.rop3WorldView(g.world3);
  assert.equal(v().cameraState, 16);
  assert.equal(v().fadeLevel, 100, '@0x71f58: on starts at 100 (image clear)');
  const pctOf = () => W3.peekDrawMap(g.world3, 0).find((o) => o.op === 'fillAlpha')?.pct ?? null;
  assert.equal(pctOf(), 0, 'clear start: a pct-0 fill (draws nothing, @0x39260)');
  const levels = [];
  while (v().cameraState === 16 && levels.length < 20) { W3.mapProcCamera(g.world3); levels.push(v().fadeLevel); }
  assert.deepEqual(levels, [75, 50, 25, 0, 0], 'four 25-steps, then the step below the stop byte zeroes and ends');
  assert.equal(v().mapDelete, 1, 'the on terminal sets +0xcc (@0x76c1c)');
  assert.equal(v().cameraState, 0, 'camera eff off');
  assert.equal(v().deleteColor >>> 0, 0, 'b1==0 -> +0xdc black (@0x71f78)');
});

test('P3-G1 fx: the black room (op71 mapDelete) paints the delete colour, no room art', () => {
  const fx = fxWith((f) => { f.mapDelete = 1; f.deleteColor = 0x003050; }); // rgb(80,48,0)-ish word
  assert.equal(mapFxHidesRoom(fx), true, 'mapDelete hides the room image');
  const ops = planMapFxOverlays(fx, { lcdW: LCD_W, lcdH: LCD_H });
  assert.ok(ops.some((o) => o.kind === 'mapDelete' && o.alpha01 === 1), 'a solid delete fill');
  const c = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(c.ctx, LCD_W, LCD_H, 'rgb(255,255,255)');
  for (const op of ops) paintMapFxOverlay(c.ctx, op, LCD_W, LCD_H);
  assert.deepEqual(rgbaAt(c.px, 5, 5), [80, 48, 0, 255], 'delete colour word fills the screen');
});

test('P3-G1 fx: a tone (op80) overlays its colour at the ramp alpha; tone-off paints nothing', () => {
  const fx = fxWith((f) => { f.tone.on = 1; f.tone.color = 0x00ff00; f.tone.alpha = 50; }); // rgb(0,255,0)
  const ops = planMapFxOverlays(fx, { lcdW: LCD_W, lcdH: LCD_H });
  const tone = ops.find((o) => o.kind === 'tone');
  assert.ok(tone && Math.abs(tone.alpha01 - 0.5) < 1e-6, 'tone alpha = level/100');
  const c = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(c.ctx, LCD_W, LCD_H, 'rgb(0,0,0)');
  for (const op of ops) paintMapFxOverlay(c.ctx, op, LCD_W, LCD_H);
  const g = rgbaAt(c.px, 120, 200);
  assert.ok(g[1] > 100, `green tint visible (${g})`);
  const off = fxWith((f) => { f.tone.on = 0; f.tone.alpha = 50; });
  assert.ok(!planMapFxOverlays(off, { lcdW: LCD_W, lcdH: LCD_H }).some((o) => o.kind === 'tone'), 'tone-off -> no overlay');
});

test('P3-G1 fx: flash (op73) is a solid flash; shake (op84) moves the room origin per frame', () => {
  const fx = fxWith((f) => { f.state = 3; f.count = 4; f.flash.mode = 1; });
  const ops = planMapFxOverlays(fx, { lcdW: LCD_W, lcdH: LCD_H });
  assert.ok(ops.some((o) => o.kind === 'flash'), 'a flash overlay');
  // shake ramp: a real op84 arms state 4; stepMapFx draws a fresh UM_Rand pair into
  // shakeX/shakeY each frame (procCamera @0x768f8 mvn #4 = -5 ranges).
  const g = session([], (lo, hi) => { const v = (lo + hi); return v; });
  g.enterMap(0);
  execOne(g, 84, [10]); // 10 frames
  assert.equal(W3.mapGetCameraState(g.world3), 4, 'op84 arms shake state 4');
  const seen = new Set();
  for (let i = 0; i < 6; i += 1) { W3.mapProcCamera(g.world3); const vv = W3.rop3WorldView(g.world3); seen.add(`${vv.shakeX},${vv.shakeY}`); }
  assert.equal(seen.size, 1, 'the injected rng gives a deterministic shake pair');
  const [[xs, ys]] = [...seen].map((s) => s.split(',').map(Number));
  assert.ok(xs >= -5 && xs <= 0, `shakeX in [-5,0] (${xs})`);
  assert.ok(ys >= -5 && ys <= 5, `shakeY in [-5,5] (${ys})`);
});

test('P3-G1 fx: op84 shake terminates and zeroes the offsets at the ramp end', () => {
  const g = session([], (lo) => lo);
  g.enterMap(0);
  execOne(g, 84, [3]);
  for (let i = 0; i < 6; i += 1) W3.mapProcCamera(g.world3);
  const vv = W3.rop3WorldView(g.world3);
  assert.equal(vv.shakeX, 0, 'offsets zeroed after the ramp');
  assert.equal(vv.shakeY, 0);
  assert.equal(vv.cameraState, 0, 'shake state retired');
});

test('P3-G1 fx: op85 shake-move walks MAP_SHAKE_PATTERN @0xa02e8 into the axis cell', () => {
  assert.deepEqual([...MAP_SHAKE_PATTERN_ROP3], [-3, -6, -14, -7, -3, 0, 3, 6, 14, 7, 3, 0]);
  const g = session();
  g.enterMap(0);
  execOne(g, 85, [1, 2]); // axis X, b=2 -> 12 frames
  assert.equal(W3.mapGetCameraState(g.world3), 20, 'op85 arms shake-move state 20');
  const walk = [];
  for (let i = 0; i < 3; i += 1) { W3.mapProcCamera(g.world3); walk.push(W3.rop3WorldView(g.world3).shakeX); }
  assert.deepEqual(walk, [-3, -6, -14], 'pattern feeds the X cell one step per frame');
});

/* ============================ BGI / FGI layers ============================ */

test('P3-G1 bgi: the cond-13 BGI layer paints a room tint; null BGI paints nothing', () => {
  const c = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(c.ctx, LCD_W, LCD_H, 'rgb(40,40,40)');
  const before = Uint8ClampedArray.from(c.px);
  const none = paintBgiLayer(c.ctx, null, LCD_W, LCD_H);
  assert.equal(none.overlay, 'none', 'no BGI -> no paint');
  assert.equal(changedBox(before, c.px, LCD_W, LCD_H), null, 'null BGI leaves the backdrop untouched');
  const audit = paintBgiLayer(c.ctx, { tint: 0x0020ff, mode: 1, file: 'bgi/IMG_BGI_01' }, LCD_W, LCD_H);
  assert.equal(audit.overlay, 'bgi', 'a real BGI tints');
  assert.notEqual(changedBox(before, c.px, LCD_W, LCD_H), null, 'BGI changed pixels');
});

test('P3-G1 fgi: the model-only FGI layer draws nothing for the -1 early exit (cond 14 dead)', async () => {
  // V-P3-B correction: cond 14 has ZERO decoded-corpus sites; Map_drawFgi always
  // takes the -1 exit. planMapFxOverlays / paintFgiLayer must model, never invent:
  // a null / alpha-0 fgi paints nothing.
  const { paintFgiLayer } = await import("../../../src/packs/rop3/presentation/render/effects.js");
  const c = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(c.ctx, LCD_W, LCD_H, 'rgb(60,60,60)');
  const before = Uint8ClampedArray.from(c.px);
  assert.equal(paintFgiLayer(c.ctx, null, LCD_W, LCD_H).overlay, 'none');
  assert.equal(paintFgiLayer(c.ctx, { a: 1, b: 2, c: 3, alpha: 0 }, LCD_W, LCD_H).overlay, 'none');
  assert.equal(changedBox(before, c.px, LCD_W, LCD_H), null, 'dead FGI paints zero pixels');
});

/* ============================ cursor + particles + fire ============================ */

test('P3-G1 cursor: the world cursor is hidden while cursor+0x22 == 0 (the @0x35e2c gate)', () => {
  assert.equal(planWorldCursor(null), null, 'no cursor -> nothing');
  assert.equal(planWorldCursor({ x: 10, y: 10, mot: 0, visible: 0 }), null, 'invisible cursor hidden');
  const p = planWorldCursor({ x: 10, y: 10, mot: 1, visible: 1 }, { ox: 5, oy: 5 });
  assert.equal(p.record, 'i/MGR_P_CUR_0', 'the staged cursor container');
  assert.deepEqual({ x: p.x, y: p.y }, { x: 15, y: 15 }, 'world point + viewport origin');
});

test('[P3-C10] cond-18 pars resolve the po/ trio by (po, spr) independently (Objects_makeParObj @0x8413c/@0x8419c/@0x841b8)', () => {
  assert.deepEqual(parObjNames(9, 0), { config: 'po/PAR_PO_09', definition: 'po/SPR_PO_00', container: 'po/MGR_PO_00' });
  assert.deepEqual(parObjNames(0, 2), { config: 'po/PAR_PO_00', definition: 'po/SPR_PO_02', container: 'po/MGR_PO_02' });
});

test('P3-G1 fire: op81 sets the fire cell and the room reads it (Map_drawFireEffect @0x7638c)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 81, [1]);
  assert.equal(W3.rop3WorldView(g.world3).fire, 1, 'op81 arms the fire flag (+0x100) Map_drawMap reads @0x758cc');
  // [rop3-parity-room] Map_drawFireEffect @0x74300 is now expanded natively:
  // five DM_FillRectBlendingRGB mode-5 bands (colours @0x7445c-@0x7446c).
  const bands = W3.peekDrawMap(g.world3, 0).filter((o) => o.op === 'fillBlend' && o.mode === 5);
  assert.deepEqual(bands.map((o) => o.color), [0xc89334, 0xd1af37, 0xe9ce3d, 0xf0dd3e, 0xfffa4e], 'Map_drawFireEffect is called');
  execOne(g, 81, [0]);
  assert.equal(W3.rop3WorldView(g.world3).fire, 0, 'op81 off clears it');
});

/* ============================ obj/door banks written + replay ============================ */

test('P3-G1 banks: op40 = Objects_setDoorState(max(1-b1,0)) + _switchDoor bit (set iff value==1)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 40, [0, 0]); // state = max(1-s8(0),0) = 1 (rsbs r1,r1,#1 @0x45848)
  assert.equal(g.game.doors[0].state, 1, 'live door state written');
  assert.equal((g.game.doorBytes[0] >>> 0) & 1, 1, '_switchDoor cell fileIdx(0)*10+0 set');
  execOne(g, 40, [0, 1]); // state = max(1-1,0) = 0
  assert.equal(g.game.doors[0].state, 0);
  assert.equal((g.game.doorBytes[0] >>> 0) & 1, 0, 'setBitSwitch: value==1 sets, anything else CLEARS (@0x4c6b4/@0x4c6c4)');
  execOne(g, 40, [0, 2]); // state = max(1-2 -> lo -> 0,0) = 0 (movlo @0x4584c)
  assert.equal(g.game.doors[0].state, 0, 'b1>=1 is state 0 (the audit text said b1-1; the binary wins)');
});

test('P3-G1 banks: new-game fills (_switchDoorExist/top/par/zone 0xFF @0x4d9f0..@0x4da40, _switchDoor 0)', () => {
  const g = session();
  g.startNewGame({ route: 0 });
  assert.ok(g.game.doorBytes.every((b) => b === 0), '_switchDoor zero-fill: every door starts closed');
  for (const name of ['doorExistBytes', 'topObjBytes', 'parObjBytes', 'zoneObjBytes']) {
    assert.ok(g.game[name].every((b) => b === 0xff), `${name}: 0xFF fill — everything exists/shown until a script clears it (initDGameData mov r1,#0xff; bl memset @0x21010)`);
  }
});

test('P3-G1 banks: op41 writes door.exist + _switchDoorExist (FF default -> clear)', () => {
  const g = session();
  g.startNewGame({ route: 0 });
  g.enterMap(0);
  assert.equal((g.game.doorExistBytes[0] >>> 1) & 1, 1, 'door 1 exists by the FF init');
  execOne(g, 41, [1, 0]); // door 1 exist=0
  assert.equal(g.game.doors[1].exist, false, 'live exist cleared');
  assert.equal((g.game.doorExistBytes[0] >>> 1) & 1, 0, '_switchDoorExist bit fileIdx(0)*10+1 cleared');
});

test('P3-G1 banks: op43 kind switch — 1/4/5 write top/zone/par cells, other kinds pop (@0x457a4)', () => {
  const g = session();
  g.startNewGame({ route: 0 });
  g.enterMap(0);
  execOne(g, 43, [1, 3, 1]); // kind 1 top obj index 3 -> show
  assert.equal(g.game.objShow['1:3'], true, 'live objShow written for every kind');
  assert.equal((g.game.topObjBytes[0] >>> 3) & 1, 1, '_switchTopObj cell fileIdx(0)*10+3');
  execOne(g, 43, [4, 2, 0]); // kind 4 zone index 2 -> hide (cap 0x4b0+9, base x22 @0x4d300)
  assert.equal((g.game.zoneObjBytes[2 >> 3] >>> (2 & 7)) & 1, 0, 'cell fileIdx(0)*22+2 cleared');
  execOne(g, 43, [5, 7, 1]); // kind 5 par index 7 -> show (base x5 @0x4d26c)
  assert.equal((g.game.parObjBytes[7 >> 3] >>> (7 & 7)) & 1, 1, '_switchParObj cell 7 set');
  const before = [...g.game.norObjBytes];
  execOne(g, 43, [3, 5, 1]); // kind 3 -> live only, the switch pops (@0x4578c-@0x457a4)
  assert.equal(g.game.objShow['3:5'], true, 'g.objShow now has a writer');
  assert.deepEqual([...g.game.norObjBytes], before, 'op43 NEVER touches _switchNorObj (that belongs to op39 @0x459bc)');
});

test('P3-G1 banks: op39 kind 1/3 write the 2-bit _switchTopObjMot/_switchNorObj cells', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 39, [1, 3, 2, 0]); // kind1 index 3 action 2 -> topObjMot cell 3
  assert.equal(g.game.topObjMot[3], 2, 'port overlay kept for the tap lane');
  const motByte = g.game.topObjMotBytes[3 >> 2];
  assert.equal((motByte >>> ((3 - (3 & 3)) * 2)) & 3, 2, '2-bit setSwitch cell fileIdx(0)*10+3');
  execOne(g, 39, [3, 5, 1, 0]); // kind3 index 5 action 1 -> live motion + nor cell 5*... x20 base
  assert.equal(g.game.spriteMotions[5], 1, 'live collision action');
  const norByte = g.game.norObjBytes[5 >> 2];
  assert.equal((norByte >>> ((3 - (5 & 3)) * 2)) & 3, 1, '_switchNorObj 2-bit cell fileIdx(0)*20+5');
});

test('P3-G1 banks: op106 writes the _iTimeLData cell (charIdx*33+evtIdx) @0x522f4', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 106, [1, 2, 77]); // charIdx 1, evtIdx 2, data 77
  assert.equal(g.game.timelineBytes[1 * 33 + 2], 77, 'the native strb slot written');
});

test('P3-G1 banks: door state survives a re-entry (Map_loadMap replay @0x4ea54/@0x4e9c8)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 40, [1, 0]); // open door 1 (b1=0 -> state 1)
  assert.equal(g.game.doors[1].state, 1);
  g.enterMap(0); // rebuild from map data (state 0) then replay the bank
  assert.equal(g.game.doors[1].state, 1, 'the opened door survived the rebuild+replay');
  const g2 = session();
  g2.startNewGame({ route: 0 });
  g2.enterMap(0);
  execOne(g2, 41, [2, 0]); // hide door 2
  g2.enterMap(0);
  assert.equal(g2.game.doors[2].exist, false, 'a hidden door stays hidden across re-entry');
});

test('P3-G1 banks: cell ids carry the ROOM base (Map_getMapFileIdx @0x72620) — no cross-room aliasing', () => {
  // room 105 -> (105 % 100) + 0x1c = 33 (@0x72684) -> door 0 = cell 330 (the old scene-id fold wrote 50)
  const g = session();
  g.enterMap(105);
  execOne(g, 40, [0, 0]);
  const bit = (bytes, id) => ((bytes[id >> 3] ?? 0) >>> (id & 7)) & 1;
  assert.equal(bit(g.game.doorBytes, 330), 1, 'cell 330 written');
  assert.equal(bit(g.game.doorBytes, 50), 0, 'the scene-id cell stays clear');
  assert.equal(g.game.doorBytes[0] & 1, 0, 'map 0 door 0 untouched');
  g.enterMap(0);
  assert.equal(g.game.doors[0].state ?? 0, 0, 're-entering map 0 does NOT inherit map 105 door 0');
  g.enterMap(105);
  assert.equal(g.game.doors[0].state, 1, 'map 105 door 0 still open');
});

test('P3-U1 banks: scenes of one room share the per-room banks (Map_eventSceneInfo @0x722c8/@0x722e0 room byte)', () => {
  const three = () => [door(), door(), door()];
  const g = session([mkMap(9, three(), 3), mkMap(11, three(), 3), mkMap(12, three(), 5)]);
  const bit = (bytes, id) => ((bytes[id >> 3] ?? 0) >>> (id & 7)) & 1;
  const two = (bytes, id) => ((bytes[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;
  g.enterMap(9);
  execOne(g, 40, [2, 0]); // door 2 open -> _switchDoor cell 3*10+2
  execOne(g, 41, [1, 0]); // door 1 hidden -> _switchDoorExist cell 31
  execOne(g, 39, [3, 4, 2, 0]); // kind-3 motion -> _switchNorObj slot 3*20+4 (getMapSwitchNorObj ×20 @0x4d0b8)
  execOne(g, 43, [1, 3, 0]); // kind-1 hide -> _switchTopObj cell 33
  assert.deepEqual([bit(g.game.doorBytes, 32), bit(g.game.doorBytes, 92), bit(g.game.doorExistBytes, 31),
    two(g.game.norObjBytes, 64), bit(g.game.topObjBytes, 33)], [1, 0, 0, 2, 0]);
  g.enterMap(11); // same room 3: the Map_loadMap replays (@0x771b8/@0x771bc) restore the doors
  assert.deepEqual([g.game.doors[2].state, g.game.doors[1].exist], [1, false]);
  g.enterMap(12); // room 5: cells 52/51 untouched
  assert.deepEqual([g.game.doors[2].state, g.game.doors[1].exist], [0, true]);
});

test('P3-G1 banks: the dg_u cells are non-zero (projectRoP3RunRecord exports real banks)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 40, [0, 0]);
  execOne(g, 106, [0, 0, 9]);
  assert.ok(g.game.doorBytes.some((b) => b !== 0), 'doorBytes carries the set bit');
  assert.ok(g.game.timelineBytes.some((b) => b !== 0xff && b !== 0), 'timelineBytes carries the write');
});

/* ============================ mapFx view + reset on enterMap ============================ */

test('P3-G1 fx: the covered / mapDelete terminals do NOT leak across enterMap (Map_initVar clear)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 71, [1, 0, 0, 0, 0]); // mapDelete on
  assert.equal(W3.rop3WorldView(g.world3).mapDelete, 1);
  g.enterMap(0); // Map_loadMap: a fresh camera block + Map_initVar
  assert.equal(W3.rop3WorldView(g.world3).mapDelete, 0, 'mapDelete reset on entry');
  assert.equal(W3.rop3WorldView(g.world3).covered, 0, 'covered reset on entry');
});

test('P3-G1 fx: snapshot().mapFx carries the renderer view', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 70, [0, 1, 5]); // cover-in
  g.tick(); g.tick();
  const snap = g.snapshot();
  assert.ok(snap.mapFx && typeof snap.mapFx === 'object', 'snapshot exposes mapFx');
  assert.equal(snap.mapFx.state, 6, 'the cover-in state is visible to the renderer');
});

/* ============================ boot renderRoom integration (pixels on canvas) ============================ */
// The LESSON-FROM-PACK-2 check: the effect must actually land on the canvas via
// boot.renderRoom (the region this job owns), not just be modelled in the VM.

test('P3-G1 render: boot.renderRoom paints a covered frame black + a tone overlay (Map_drawMap order)', async () => {
  const mod = await import("../../../src/packs/rop3/adapters/boot.js");
  const base = path.join(ROOT, 'public', 'assets3');
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
  const c = makeSoftwareCanvas(LCD_W, LCD_H);
  const fillRect = c.ctx.fillRect.bind(c.ctx);
  c.ctx.fillRect = (x, y, w, h) => {
    if (c.ctx.fillStyle === '#000') c.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const renderer = {
    ctx: c.ctx,
    async loadImage(src) { const d = (await import("../../helpers/rop2-pixel-oracle.mjs")).decodeStaged(src); return { ...d, __id: src }; },
  };
  const boot = await mod.createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  await boot.paintFirstRoom();
  // Arm a full cover (the +0x76 terminal) on the VM; the next VM frame's
  // Map_drawMap clears to black and returns (@0x75298), renderRoom paints it.
  boot.session.world3.cam[W3.CAM.COVERED] = 1;
  boot.session.tick();
  const room = await boot.renderRoom();
  assert.equal(room.mapFx.hidden, true, 'renderRoom reports the room hidden under the cover');
  assert.deepEqual(room.mapFx.ops, ['fill'], 'Map_drawMap stops after the clear');
  assert.deepEqual(rgbaAt(c.px, 120, 200), [0, 0, 0, 255], 'a covered frame is black on the real canvas');
});

test('[P3-C05] slots: op16/17 bytes, op15 id match, op14 free, every map load frees, resetRoP3Run frees, stale bytes stay', () => {
  const g = session();
  g.enterMap(0);
  assert.equal(execOne(g, 16, [1, 0, 0, 4]), 0, 'op16 always yields');
  assert.equal(execOne(g, 17, [23, 1, 0, 5, 5, 0, 0, 4]), 0, 'op17 yields when not skipping');
  const ev = g.evtSpr;
  assert.deepEqual([ev.count, ev.flag], [2, 1], 'the op17 second load is refused (count 2)');
  assert.deepEqual(ev.slots.map((s) => [s.id, s.motion, s.play, s.pos, s.loaded, s.name, s.container]),
    [[1, 0, 0, 4, true, 's/SPR_EVT_01', 'i/MGR_EVT_01'], [23, 1, 0, 5, true, 's/SPR_EVT_23', 'i/MGR_EVT_23']]);
  execOne(g, 15, [23, 2, 1]);
  assert.deepEqual([ev.slots[1].motion, ev.slots[1].play, ev.slots[1].frame, ev.slots[0].motion], [2, 1, 0, 0], 'only the id-23 slot changes');
  execOne(g, 14, []);
  assert.deepEqual([ev.count, ev.slots[0].loaded, ev.slots[1].loaded, ev.slots[1].id], [0, false, false, 23]);
  execOne(g, 16, [2, 0, 1, 4]);
  assert.deepEqual([ev.count, ev.slots[0].id, ev.slots[0].loaded, ev.flag], [1, 2, true, 1], 'b2 != 0 leaves [0x501]');
  g.wait = null; g.funcQueue = []; // execOne parked a yield outside any event
  g.enterMap(105); // LoadFrame -> Map_releaseMap -> freeAllSpr (@0x77240/@0x4a904), initValue count 0 (@0x4a97c)
  assert.deepEqual([ev.count, ev.slots[0].loaded, ev.slots[0].id, ev.slots[0].pos], [0, false, 2, 4]);
  execOne(g, 16, [8, 0, 0, 4]);
  g.wait = null; g.funcQueue = [];
  g.resetRoP3Run();
  assert.deepEqual([g.evtSpr.count, g.evtSpr.slots[0].loaded, g.evtSpr.slots[0].id], [0, false, 8]);
  assert.deepEqual(g.snapshot().evtSpr.slots.map((s) => s.loaded), [false, false]);
});

test('[P3-C05] the walk runs only on frames EventMgr_Render draws; heldRenderFrame only on player-held waits', () => {
  const g = session();
  g.enterMap(0);
  g.world3Hooks.evtSprMaxFrame = () => 5;
  execOne(g, 16, [1, 0, 0, 4]); // parks 'yield' in no event: _eventRendersFrame needs a wait/queue
  g._effSpriteFrameEnd();
  assert.deepEqual(g.evtSprFrame.map((d) => d.cell), [0]);
  g.skipping = true; g._effSpriteFrameEnd();
  assert.equal(g.evtSprFrame, null, 'no draw under skip (@0x4c034/@0x4c03c)');
  g.skipping = false;
  g.wait = 'dialogue'; g.dialogue = { rawText: 'x', dwell: 20 };
  assert.equal(g.heldRenderFrame(), false, 'a counted box is ticked by the host, never held');
  g.dialogue = { rawText: 'x' };
  assert.equal(g.heldRenderFrame(), true);
  assert.deepEqual(g.evtSprFrame.map((d) => d.cell), [1]);
  g.wait = 'popup';
  assert.equal(g.heldRenderFrame(), true);
  g.wait = 'delay';
  assert.equal(g.heldRenderFrame(), false, 'ticked waits step in tick()');
  g.wait = null; g.dialogue = null; g.funcQueue = [];
  g.tick();
  assert.equal(g.evtSprFrame, null, 'room idle: GameFrame_Render');
});

test('[P3-C05/A-01] SP_loadSprite resets slot+0x44 to cell 0 on op16/op17 reuse after free, enterMap, and resetRoP3Run', () => {
  const spr = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/sprites.json'), 'utf8')).sprites;
  const recs = new Map(
    spr.filter((r) => r.name.startsWith('s/SPR_EVT_') && r.payloadHex)
      .map((r) => [r.name, parseSpriteRecord3(Uint8Array.from(Buffer.from(r.payloadHex, 'hex')), r.name)]),
  );
  const g = session();
  g.enterMap(0);
  g.world3Hooks.evtSprMaxFrame = (name, motion) => (recs.has(name) ? getMaxFrame3(recs.get(name), motion, 0) : -1);
  g.world3Hooks.evtSprLoadable = (name) => recs.has(name);

  // Minimal oracle case 0: load EVT_09 [9,0,1,4], draw 5 times, free, reload [9,0,1,4], draw -> cell 0 / frame 1
  execOne(g, 16, [9, 0, 1, 4]);
  for (let k = 0; k < 5; k += 1) g._effSpriteFrameEnd();
  assert.deepEqual([g.evtSprFrame[0].cell, g.evtSpr.slots[0].frame], [4, 5]);
  execOne(g, 14, []);
  assert.equal(g.evtSpr.slots[0].frame, 5, 'freeAllSpr leaves stale +0x44 byte untouched until next load');
  execOne(g, 16, [9, 0, 1, 4]);
  assert.equal(g.evtSpr.slots[0].frame, 0, 'SP_loadSprite @0x8ba48/@0x8ba4c zeroes slot+0x44');
  g._effSpriteFrameEnd();
  assert.deepEqual([g.evtSprFrame[0].cell, g.evtSpr.slots[0].frame], [0, 1], 'reloaded EVT_09 draws cell 0 and advances to 1');

  // op17 two-slot reuse (e.g. EVT_23 motion 1 in both slots) + refused third load
  execOne(g, 14, []);
  execOne(g, 17, [17, 0, 0, 4, 23, 1, 0, 0]);
  g._effSpriteFrameEnd();
  g._effSpriteFrameEnd();
  assert.deepEqual(g.evtSpr.slots.map((s) => s.frame), [2, 2]);
  assert.equal(execOne(g, 16, [9, 0, 1, 4]), 0, 'third load refused when count == 2 (@0x4aa44)');
  assert.deepEqual(g.evtSpr.slots.map((s) => s.frame), [2, 2], 'refused load does not touch active slots');
  execOne(g, 14, []);
  execOne(g, 17, [23, 1, 0, 0, 23, 1, 0, 1]);
  assert.deepEqual(g.evtSpr.slots.map((s) => s.frame), [0, 0], 'both op17 slots reset to 0 on load');
  g._effSpriteFrameEnd();
  assert.deepEqual(g.evtSprFrame.map((d) => [d.slot, d.id, d.motion, d.cell]), [[0, 23, 1, 0], [1, 23, 1, 0]]);

  // Map-change and new-run reuse
  g.wait = null; g.funcQueue = [];
  g.enterMap(105);
  assert.deepEqual(g.evtSpr.slots.map((s) => [s.loaded, s.frame]), [[false, 1], [false, 1]], 'map release keeps stale frame bytes');
  execOne(g, 16, [17, 0, 0, 4]);
  g._effSpriteFrameEnd();
  assert.deepEqual([g.evtSprFrame[0].cell, g.evtSpr.slots[0].frame], [0, 1], 'post-enterMap load restarts at cell 0');

  g.wait = null; g.funcQueue = [];
  g.resetRoP3Run();
  assert.equal(g.evtSpr.slots[0].frame, 1, 'resetRoP3Run keeps stale frame byte');
  execOne(g, 16, [17, 0, 0, 4]);
  g._effSpriteFrameEnd();
  assert.deepEqual([g.evtSprFrame[0].cell, g.evtSpr.slots[0].frame], [0, 1], 'post-resetRoP3Run load restarts at cell 0');
});

test('[SB-16 H-1] heldRenderFrame also walks drawEvtEffSeeTime and draws the mosaic samples (Render on a held frame)', () => {
  const g = session();
  g.enterMap(0);
  g.game.seeTime = { state: 0, counter: 0, hour: 24, min: 0, sec: 0, toHour: 0, toMin: 0 };
  g.wait = 'dialogue'; g.dialogue = { rawText: 'x', dwell: 20 };
  assert.equal(g.heldRenderFrame(), false, 'a counted box is ticked by the host');
  assert.equal(g.game.seeTime.counter, 0);
  g.dialogue = { rawText: 'x' };
  assert.equal(g.heldRenderFrame(), true);
  assert.deepEqual([g.seeTimeFrame, g.game.seeTime.counter], [{ state: 0, hour: 24, min: 0, sec: 0 }, 1]);
  const calls = [];
  const rng = g.rng;
  g.rng = (lo, hi) => { calls.push([lo, hi]); return rng(lo, hi); };
  g.evtFx.w8(EVF.EVTFX.M_LEVEL, 7);
  g.heldRenderFrame();
  assert.deepEqual(calls, [[0, 240 % 7 - 1], [0, 400 % 7 - 1]], 'DM_ProdLcdMosaic @0x4c244: sx then sy (@0x3f1b4/@0x3f1cc)');
  assert.equal(g.world3Mosaic.length, 1);
  g.skipping = true;
  calls.length = 0;
  assert.equal(g.heldRenderFrame(), false);
  assert.deepEqual(calls, []);
});

/* ============================ [P3-C10] cond-18 pars ============================ */

const PARJ = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/particles.json'), 'utf8')).records;
const parRes = (name) => (PARJ[name] ? Uint8Array.from(Buffer.from(PARJ[name], 'hex')) : null);
/** A scene whose entry chunk holds cond 17 x2 (events 5, 6) and cond 18 (po 0, spr 0 at 140,140). */
function zoneParMap(id, roomId) {
  const hex = 'ed0a0014001e2805' + 'ed32003c000a0a06' + 'ec00008c008c00';
  return { ...mkMap(id, [], roomId), conditions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] } };
}
function lcg(seed) { const f = (lo, hi) => { f.state = (Math.imul(f.state, 1664525) + 1013904223) >>> 0; f.count += 1; const v = f.state >>> 16; const m = (hi - lo + 1) >>> 0; return (lo + (m === 0 ? v : v % m)) | 0; }; f.state = seed >>> 0; f.count = 0; return f; }

test('[P3-C10] cond 18 builds a live par set; every Map_drawMap walk runs the kind-5 arm (VM == the pinned parObjDraw)', () => {
  const rng = lcg(12345);
  const g = session([zoneParMap(7, 3)], rng);
  g.world3Hooks = { ...g.world3Hooks, parObjRes: parRes, parMaxFrame: () => 0, drawLists: () => ({ par: g.game.parObjs.length }) };
  g.enterMap(7);
  assert.deepEqual(g.game.parObjs, [{ x: 140, y: 140, po: 0, spr: 0 }]);
  assert.deepEqual([rng.count, rng.state], [30, 3662258255], 'makeParObj @0x84178 burst under the test LCG');
  assert.deepEqual([g._parSets[0].config, g._parSets[0].definition, g._parSets[0].container], ['po/PAR_PO_00', 'po/SPR_PO_00', 'po/MGR_PO_00']);
  assert.equal(g.game.objShow['5:0'], true);
  // mirror: the same arm, the same stream, the session's frame clock
  const mrng = lcg(12345); let clock = 0n;
  const env = { rand: mrng, now: () => clock };
  const mirror = PAR.parObjMake(env, parRes('po/PAR_PO_00'), 140, 140);
  for (let f = 0; f < 30; f += 1) {
    if (f === 12) g.situReenter(); // SetElementFunc -> SetFirstDraw: the next GameFrame frame resets the clock
    g.tick(); clock += 50n;
    if (f === 0 || f === 12) PAR.particleTimeReset(mirror.set); // enterMap / situReenter first-draw frames
    const node = g.world3Frame.find((o) => o.op === 'object' && o.kind === 5);
    const exp = [];
    PAR.parObjDraw(env, mirror, { ox: node.x, oy: node.y, effect: node.effect, maxFrame: 0 }, (d) => exp.push(d));
    const got = g.world3Frame.filter((o) => o.op === 'parParticle').map(({ frame, x, y, alpha, effect }) => ({ frame, x, y, alpha, effect }));
    assert.deepEqual(got, exp, `frame ${f}`);
    assert.equal(rng.state, mrng.state, `frame ${f}: one UM_Rand stream`);
  }
  g.game.objShow['5:0'] = false; // op43 kind 5 hide: the arm returns @0x83e3c before the sim
  const s0 = rng.state; g.tick();
  assert.equal(g.world3Frame.filter((o) => o.op === 'parParticle').length, 0);
  assert.equal(rng.state, s0, 'a hidden par draws no UM_Rand');
});

test('[P3-C10] no config staged -> no set, no UM_Rand, no draw (fail closed); a peek never runs the sim', () => {
  const rng = lcg(5);
  const g = session([zoneParMap(7, 3)], rng);
  g.world3Hooks = { ...g.world3Hooks, drawLists: () => ({ par: g.game.parObjs.length }) };
  g.enterMap(7);
  assert.equal(g._parSets[0].set, null);
  assert.equal(rng.count, 0);
  g.tick();
  assert.equal(g.world3Frame.filter((o) => o.op === 'parParticle').length, 0);
  const env = { ...g.world3.env, parObject: () => assert.fail('peek ran the par sim') };
  W3.peekDrawMap({ ...g.world3, env }, 1, { par: 1 }, {});
});

test('[SB-17 U-Z1] op43 kind 4/5 hide live (zone record + objShow + bank) and the entry replay restores them (onMsgMapEvent @0x4c450/@0x4c454)', () => {
  const g = session([zoneParMap(7, 3), zoneParMap(9, 56)]);
  g.enterMap(7); // room 3 -> fileIdx 3: zone base 66, par base 15
  assert.deepEqual(g.game.zones.map((z) => z.enabled), [true, true]);
  execOne(g, 43, [4, 1, 0]);
  execOne(g, 43, [5, 0, 0]);
  assert.deepEqual(g.game.zones.map((z) => z.enabled), [true, false], 'Objects_setShow(4) writes the zone record +0xa');
  assert.deepEqual(g._world3Objects().zones.map((z) => z.show), [1, 0], 'Cursor_checkObject skips the hidden zone');
  assert.equal(g.game.zoneObjBytes[8], 0xf7, 'bit 67 (66 + 1) cleared');
  assert.equal(g.game.parObjBytes[1], 0x7f, 'bit 15 cleared');
  g.enterMap(0); g.enterMap(7);
  assert.deepEqual(g.game.zones.map((z) => z.enabled), [true, false], 'setZoneObjectIdx replays the hide');
  assert.deepEqual([g.game.objShow['4:0'], g.game.objShow['4:1'], g.game.objShow['5:0']], [true, false, false]);
  execOne(g, 43, [4, 1, 1]);
  g.enterMap(0); g.enterMap(7);
  assert.deepEqual(g.game.zones.map((z) => z.enabled), [true, true], 'a re-show replays too');
  // room 56: Map_getMapFileIdx > 0x37 -> no replay (@0x4eaf8), although setSwitchZoneObj still wrote the bank
  g.enterMap(9);
  execOne(g, 43, [4, 1, 0]);
  assert.equal(g.game.zoneObjBytes[30], 0xf7, 'bank id (56-45)*22 + 1 = 243 written');
  g.enterMap(0); g.enterMap(9);
  assert.deepEqual(g.game.zones.map((z) => z.enabled), [true, true], 'no replay above 0x37: the fresh zones are shown');
});

test('[P3-C08] the op20 route names Map_EffdrawMap (no UNKNOWN reader left)', () => {
  assert.match(ROP3_FUNCTION_ROUTES[20].callee, /Map_EffdrawMap/);
  assert.ok(!/UNKNOWN/.test(ROP3_FUNCTION_ROUTES[20].route));
});

test('[SB-17 H-3] a held frame runs the MainFrame head + clock, Map_drawMap(0) and the effdraw on the live-map branch only', () => {
  const g = session([zoneParMap(7, 3)]);
  g.world3Hooks = { ...g.world3Hooks, parObjRes: parRes, parMaxFrame: () => 0, drawLists: () => ({ par: g.game.parObjs.length }) };
  g.enterMap(7); g.tick();
  g.wait = 'dialogue'; g.dialogue = { rawText: 'x' };
  const f0 = g.world3Frame; const m0 = g._mainFrameCount; const c0 = g._particleClockMs;
  assert.equal(g.heldRenderFrame(), true);
  assert.notEqual(g.world3Frame, f0, 'Map_drawMap(0) @0x4c294 ran');
  assert.deepEqual([g._mainFrameCount, g._particleClockMs], [m0 + 1, c0 + 50], 'MainFrame_Process + wall clock');
  assert.equal(Buffer.from(g._parSets[0].set.hdr.subarray(0x38, 0x40)).readBigInt64LE(), BigInt(g._particleClockMs),
    'the par ParticleOnIdle ran at the held frame clock');
  g.effDraw = { on: 1, effect: 17, alpha: 255 };
  g.heldRenderFrame();
  assert.equal(g.world3EffFrame[0].op, 'effMapImg');
  assert.ok(g.world3EffFrame.some((o) => o.op === 'effObject' && o.kind === 5), 'the effdraw par walk (@0x751c0) ran');
  g.offscreenMode = 2;
  const f1 = g.world3Frame;
  g.heldRenderFrame();
  assert.equal(g.world3Frame, f1, 'drawOffScreen frames draw no map'); assert.equal(g.world3EffFrame, null);
  g.offscreenMode = 0; g.skipping = true;
  assert.equal(g.heldRenderFrame(), false);
});
});

// --- tests/rop3-audit-G4-minigames.test.js ---
await __suiteDescribe("rop3-audit-G4-minigames", async () => {
/** Audit pack-3 JOB P3-G4 proof file — the minigame surfaces:
 *    light-keyproc-table-misread      MiniGame_Light_KeyProc @0x7c9f4 table
 *    press-gauge-exact-100-verdict    MiniGame_Press_gagePlus @0x7b684
 *    ana-grid-axis-misread            MiniGame_Ana_Render @0x79e3c
 *    minigame-popup-card-stripped     MiniGame_DrawPopUp @0x7ada8 + t/T_MINI
 *    press-release-button-sprite-cell-model  MiniGame_Press_Release_draw @0x7b950
 *    digi-pad-art-never-blitted       MiniGame_Digi_Render @0x7c1dc
 *    calendar-render-simplified       MiniGame_Calendar_Render @0x791cc
 *  Every assertion names the native word it pins; REFUTED id
 *  registry-answer-persist-init-mismatch is deliberately NOT modelled here
 *  (native GameData_initDGameData @0x4d8b0 `bl #0x7a194` generates the key at
 *  new-game — the FF sentinel never reaches a consumer).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = new URL('../', __TESTS_URL);
const tick = (frames = 1, nowMs = 0) => ({ type: 'tick', frames, nowMs });

function openGame(slot, ctx = {}) {
  let s = createMiniGame(slot, { nowMs: 0, ...ctx });
  if (s.popup === POPUP.INTRO) s = stepMiniGame(s, KEY.OK).state;
  return s;
}

/* ---------------- light-keyproc-table-misread ---------------- */

test('P3-G4 light keymap: RIGHT shifts forward, LEFT/4 shift BACK, DOWN is CONSUMED, 5 presses', () => {
  let s = openGame(2, { rng: (lo) => lo });
  // RIGHT: entry idx1 @0x7ca2c `b 0x7cb1c` — the SHIFT arm, not pressSelect.
  s = stepMiniGame(s, KEY.RIGHT).state;
  assert.equal(s.combo, 1, 'RIGHT → shiftCurSel3 add (@0x77324, cmn r2,#4 @0x772fc)');
  assert.equal(s.attempts, 5, 'RIGHT burns NO attempt (the old port popped the combo here)');
  // LEFT: entry idx2 @0x7ca30 `b 0x7cb1c` with key −3 → fall-through 0x77304 sub.
  s = stepMiniGame(s, KEY.LEFT).state;
  assert.equal(s.combo, 0, 'LEFT steps BACKWARD (0x77304 sub arm)');
  s = stepMiniGame(s, KEY.LEFT).state;
  assert.equal(s.combo, 5, 'backward wraps mod 6: 0 → 5 ((cursor+5+1)%6 via idivmod @0x9bbc4)');
  // '4' → 0x7cb0c `b 0x7cb1c` → beq 0x77304: sub.
  s = stepMiniGame(s, 0x34).state;
  assert.equal(s.combo, 4, "'4' steps backward (@0x772e8 `cmp r2,#0x34; beq 0x77304`)");
  // '6' → 0x7cb14 → 0x77324: add.
  s = stepMiniGame(s, 0x36).state;
  assert.equal(s.combo, 5, "'6' steps forward (@0x772f4 `cmp r2,#0x36; beq 0x77324`)");
  // DOWN: entry idx3 @0x7ca34 `b 0x7cb18` = `pop {r4, pc}` — consumed.
  const before = { combo: s.combo, attempts: s.attempts };
  s = stepMiniGame(s, KEY.DOWN).state;
  assert.equal(s.combo, before.combo, 'DOWN does NOT shift (0x7cb18 consume)');
  assert.equal(s.attempts, before.attempts, 'DOWN does not select either');
  // OK/'5' pressSelect @0x7cb30 → 0x7c960.
  s = stepMiniGame(s, 0x35).state;
  assert.equal(s.attempts, 4, "'5' → pressSelect (entry @0x7cb10 `b 0x7cb30`)");
  s = stepMiniGame(s, KEY.UP).state;
  assert.equal(s.attempts, 4, 'UP consumed (idx4 @0x7ca38 `b 0x7cb18`)');
});

test('P3-G4 light: walk to combo 5 with ONE backward step and solve variant 0 → bit-52 path live', () => {
  let s = openGame(2, { rng: (lo) => lo });
  s = stepMiniGame(s, KEY.LEFT).state;                          // 0 → 5 (native back-shift)
  assert.equal(s.combo, 5);
  // press combos 5,0,2,3? solve requires XOR of picked unit rows all-lit:
  // variant 0 rows {0,2,3} lit (pinned in rop3-minigames); walk with the
  // FIXED map: RIGHT 0→…; here use forwards/backwards only.
  for (let i = 0; i < 3; i += 1) s = stepMiniGame(s, KEY.RIGHT).state; // 5→0→1→2
  s = stepMiniGame(s, KEY.OK).state;                            // combo 2
  s = stepMiniGame(s, KEY.LEFT).state;                          // 2→1
  s = stepMiniGame(s, KEY.LEFT).state;                          // 1→0
  s = stepMiniGame(s, KEY.OK).state;                            // combo 0
  s = stepMiniGame(s, KEY.RIGHT).state;                         // 0→1
  s = stepMiniGame(s, KEY.RIGHT).state;                         // 1→2
  s = stepMiniGame(s, KEY.RIGHT).state;                         // 2→3
  s = stepMiniGame(s, KEY.OK).state;                            // combo 3 → all lit
  assert.equal(s.popup, POPUP.SUCCESS, 'combos {2,0,3} via forward+backward shifts solve variant 0');
});

/* ---------------- press-gauge-exact-100-verdict ---------------- */

test('P3-G4 gagePlus: exactly 100 stores and returns (bxle lr @0x7b6c0); the verdict fires on >100 only', () => {
  let s = openGame(6, { nowMs: 0 });                            // step 6 (slot 6)
  for (let i = 0; i < 15; i += 1) s = stepMiniGame(s, KEY.OK).state; // 90
  s = stepMiniGame(s, KEY.OK).state;                            // +6 → exactly 96+... (16th = 96)
  assert.equal(s.gauge, 96);
  s = stepMiniGame(s, { type: 'tick', frames: 9, nowMs: 1 }).state; // decay wrap −3 → 93
  assert.equal(s.gauge, 93, 'decay twin intact after the gate change');
  let p = openGame(6, { nowMs: 0 });
  for (let i = 0; i < 16; i += 1) p = stepMiniGame(p, KEY.OK).state;   // 96
  p = stepMiniGame(p, { type: 'tick', frames: 8, nowMs: 1 }).state;    // no decay wrap
  p = stepMiniGame(p, KEY.OK).state;                            // 96+6 = 102 → clamp + judge
  assert.equal(p.gauge, 100, 'sum > 100 stores the clamp (@0x7b6c4/0x7b6c8)');
  assert.equal(p.popup, POPUP.SUCCESS, 'the >100 tail b 0x7b2f4 judges (@0x7b6cc)');
});

test('P3-G4 release hold: the +3/frame gain runs through gagePlus (Release_Render @0x7c17c `bl 0x7b684`), judged only on a >100 sum', () => {
  let s = openGame(8, { nowMs: 0 });
  s = stepMiniGame(s, KEY.OK).state;                            // hold stamp (@0x7da20 arm)
  // Held frames 37: +3·37 minus four decay wraps (f 9/18/27/36) = 99 — no
  // verdict anywhere near the clamp; the 38th frame sums 102 → clamp+judge.
  for (let f = 1; f <= 37; f += 1) s = stepMiniGame(s, tick(1, f * 50)).state;
  assert.equal(s.gauge, 99, `gauge ${s.gauge} after 37 held frames`);
  assert.equal(s.popup, POPUP.PLAY, 'no result while the sum stays ≤ 100');
  s = stepMiniGame(s, tick(1, 1900)).state;                     // 99+3 = 102 → clamp + judge
  assert.equal(s.gauge, 100);
  assert.equal(s.popup, POPUP.SUCCESS, 'the >100 held frame judges through the shared CheckSucFail tail');
});

/* ---------------- press-release-button-sprite-cell-model ---------------- */

// move-back-means (2026-10-01 native-parity pass): the render assertions below
// once pinned the pre-parity op vocabulary and several non-native readings
// (Y ladder including the 0 pad, cursor on _iAnalog_X, the keypad text bank,
// a single month slice, a 0xb9 card fill). They now pin the native LEAF ops
// of guest3.arm32, Unicorn-proven frame-by-frame in rop3-parity-minigames.
const OX = 120; const OY = 200; const DPY = 45;
const frame = (s, nowMs = (s.nowMs | 0) + 50) => stepMiniGame(s, tick(1, nowMs)).state;

test('P3-G4 button sprite: cell cycles with [st+0x44], action by slot (sub #6 / cmp #1 @0x7b988)', () => {
  const press = renderMiniGame(frame(openGame(6, { nowMs: 0 }))).find((o) => o.k === 'sprite');
  assert.ok(press, 'press renders the button sprite');
  assert.equal(press.a, 0, 'slot 6 → action 0 (movls @0x7b994)');
  assert.equal(press.frame, 0, '[st+0x44] init 0 (@0x7e1ec)');
  const release = renderMiniGame(frame(openGame(8, { nowMs: 0 }))).find((o) => o.k === 'sprite');
  assert.equal(release.a, 1, 'slot 8 → action 1 (movhi @0x7b998) — release slots get the OTHER skin');
  let s = openGame(9, { nowMs: 0 });
  s = stepMiniGame(s, tick(6, 6)).state;                        // six drawn frames; the 6th draws cell 5
  const op = renderMiniGame(s).find((o) => o.k === 'sprite');
  assert.equal(op.frame, 5, 'cell = the per-frame cycled [st+0x44] (add r0,#1 / strb r0 @0x7b9b4-0x7b9bc)');
  assert.equal(op.a, 1, 'slot 9 → action 1');
  assert.deepEqual([op.x, op.y, op.flags], [OX, OY - 0x19, 0x12]);
});

test('S13-K01 (KEEP-NATIVE): MiniGame_Press_Release_draw advances spriteFrame paused and fills bg whenever s8(gauge) !== 100 (@0x7b9ac/@0x7ba1c)', () => {
  // 1) Paused popup frame (POPUP.INTRO): decay skips, yet button sprite cell still advances drawn + 1 (@0x7b9b4..@0x7b9bc).
  let paused = createMiniGame(6, { nowMs: 0 });
  assert.equal(paused.popup, POPUP.INTRO);
  assert.equal(paused.spriteFrame, 0);
  paused = frame(paused);
  assert.equal(renderMiniGame(paused).find((o) => o.k === 'sprite').frame, 0);
  assert.equal(paused.spriteFrame, 1, 'paused frame 1 advances spriteFrame = 0 + 1');
  paused = frame(paused);
  assert.equal(renderMiniGame(paused).find((o) => o.k === 'sprite').frame, 1);
  assert.equal(paused.spriteFrame, 2, 'paused frame 2 advances spriteFrame = 1 + 1 without unpausing');

  // 2) Gauge fill gate cmp r3, #0x64; beq @0x7ba20: emits background #c6c0b6 blendFill iff s8(gauge) !== 100.
  const base = frame(openGame(6, { nowMs: 0 }));
  const subMax = frame({ ...base, decay: 5, gauge: 99 });
  const subOps = renderMiniGame(subMax).filter((o) => o.k === 'blendFill');
  assert.deepEqual(subOps.map((o) => o.rgb), [0x66605b, 0xc6c0b6], 'gauge 99 draws bar + background');
  const full = frame({ ...base, decay: 5, gauge: 100 });
  const fullOps = renderMiniGame(full).filter((o) => o.k === 'blendFill');
  assert.deepEqual(fullOps.map((o) => o.rgb), [0x66605b], 'gauge 100 omits background fill (@0x7ba1c..@0x7ba20)');
  const negSigned = frame({ ...base, decay: 5, gauge: -1 });
  const negOps = renderMiniGame(negSigned).filter((o) => o.k === 'blendFill');
  assert.deepEqual(negOps.map((o) => o.rgb), [0x66605b, 0xc6c0b6], 'signed byte != 100 draws background');
});

test('P3-G4 dial grid: 2 columns × 5 rows, x=X[i/5], y=DPY+Y[i%5] with Y = _iAnalog_Y @0xa8150 (49..); cursor on _iAnalog_SelX', () => {
  let s = createMiniGame(13, {});
  s = { ...s, cells: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], count: 4, popupV: -1, popup: 'play' };
  const cells = renderMiniGame(frame(s)).filter((o) => o.k === 'eff' && o.c === 0);
  assert.equal(cells.length, 10);
  assert.equal(new Set(cells.map((o) => `${o.x},${o.y}`)).size, 10, 'all ten dial positions distinct');
  assert.deepEqual([...new Set(cells.map((o) => o.x))].sort((a, b) => a - b), [OX + ANALOG_X[0], OX + ANALOG_X[1]]);
  assert.deepEqual([...new Set(cells.map((o) => o.y))].sort((a, b) => a - b), [49, 79, 109, 139, 168].map((y) => y + DPY), 'GOT+0xc80 → 0xa8150: the ladder starts at 49 (no 0 pad)');
  assert.deepEqual([cells[6].x, cells[6].y], [OX + ANALOG_X[1], DPY + ANALOG_Y[1]]);
  const cur = renderMiniGame(frame({ ...s, cursor: 7 })).find((o) => o.k === 'eff' && o.c === 1);
  assert.deepEqual([cur.x, cur.y, cur.mir], [OX + ANALOG_SELX[1], DPY + ANALOG_Y[2] + 4, 8], 'cursor = SelX[c/5], DPY+Y[c%5]+4, mirrored (8) on the right column (0x7a05c)');
});

test('P3-G4 dial SUBMIT: armed draws the gbm child-1 frame at SelX[2], DPY+Y[5]+4', () => {
  const armed = renderMiniGame(frame({ ...createMiniGame(0, { answer: [1, 2, 4, 5] }), armed: 1, popupV: -1, popup: 'play' }));
  const submit = armed.find((o) => o.k === 'eff' && o.c === 1);
  assert.equal(submit.src, 'i/MGR_MINI_00');
  assert.deepEqual([submit.x, submit.y], [OX + ANALOG_SELX[2], DPY + ANALOG_Y[5] + 4]);
});

test('P3-G4 popup cards: the intro/result card reads t/T_TOUCH_MINI (bank 0xb) with native DrawPopUp geometry', () => {
  const linked = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets3/linked-text.json', root)), 'utf8'));
  assert.equal(linked.banks['t/T_MINI'].entries.length, 70);
  assert.equal(linked.banks['t/T_TOUCH_MINI'].entries.length, 70);
  const touch = linked.banks['t/T_TOUCH_MINI'].entries.map((e) => e.text);
  const texts = (bank, i) => (bank === 0xb ? touch[i] : '');
  const intro = createMiniGame(0, { answer: [1, 2, 4, 5], texts });
  const ops = renderMiniGame(frame(intro));
  const t = ops.filter((o) => o.k === 'textOutline' || o.k === 'text');
  assert.deepEqual(t.map((o) => o.text), [[0xb, 0], [0xb, 1], [0xb, 2]]);
  assert.deepEqual(t.map((o) => [o.x, o.y]), [[OX, OY - 0x5a + 0x16], [OX, OY - 0x5a + 0x2c], [OX, OY - 0x5a + 0x2c + 10 + 2 * 16]]);
  assert.ok(ops.some((o) => o.k === 'fillA' && o.x === 13 && o.y === 117 && o.w === 0xd8 && o.h === 144 && o.alphaPct === 0x5a && o.rgb === 0x736d64), 'card body DM_FillRectAlphaRGB(13,117,216,2·72, 90 %) @0x7a8f4');
  const fail = frame(stepMiniGame({ ...stepMiniGame(intro, KEY.OK).state, popupV: 2, popup: POPUP.FAILURE }, tick(1, 1)).state);
  const rt = renderMiniGame(fail).filter((o) => o.k === 'textOutline');
  assert.deepEqual(rt.map((o) => o.text), [[0xb, 0], [0xb, 4]], 'result FAIL line = base+4');
  assert.equal(rt[0].y, OY - 0x2d + 0x16, 'result title at oy−0x2d+0x16');
});

test('P3-G4 host wiring: the minigames lane reads both text banks and drives the native frame seam', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('src/packs/rop3/adapters/minigames.js', root)), 'utf8');
  assert.ok(/c\.state\.art\.miniTexts = parseRoP3MiniTexts\(await fetchJson\('linked-text\.json'\)\)/.test(src), 'the mount reads /assets3/linked-text.json');
  assert.ok(/'t\/T_TOUCH_MINI'/.test(src), 'the touch bank (DrawPopUp bank 0xb) is parsed');
  assert.ok(/rop3MiniFrame\(mini\.state, input\.nowMs, rop3MiniTextFn\.bind\(null, c\)\)/.test(src), 'one MiniGame_Render frame per pump tick');
  assert.ok(/rop3MiniKeyPressed\(mini\.state, input\.key, eventNowMs\)/.test(src) && /rop3MiniKeyReleased\(mini\.state\)/.test(src), 'KeyPressed/KeyReleased seam');
});

test('P3-G4 digital lock: lamps (FillRectRGB 19×19) then the imb, then the i/MGR_MINI_04 faces/strip per phase', () => {
  let s = createMiniGame(4, { rng: ((v) => () => { v[0] = (v[0] + 5) % 12; return v[0]; })([0]), backImgIdx: 4 });
  s = stepMiniGame(s, KEY.OK).state;                            // intro close arms round 0
  s = frame(s);
  const p0 = renderMiniGame(s);
  assert.equal(p0.filter((o) => o.k === 'fill' && o.w === 0x13 && o.rgb === 0xfff5b0).length, 12, 'phase 0 lamps on (@0x7c550)');
  assert.equal(p0.filter((o) => o.k === 'eff' && o.src === 'i/MGR_MINI_04' && o.c === 0).length, 12, 'phase 0 faces (@0x7c36c)');
  while (s.phase !== 2) s = frame(s);
  const p2 = renderMiniGame(frame(s));
  assert.equal(p2.filter((o) => o.k === 'fill' && o.w === 0x13).length, 1, 'phase 2: the playback lamp only (@0x7c260)');
  assert.equal(p2.filter((o) => o.k === 'eff' && o.src === 'i/MGR_MINI_04').length, 1, 'phase 2: the current digit face only (@0x7c7fc)');
  while (s.phase !== 3) s = frame(s);
  const strip = renderMiniGame(frame(s)).find((o) => o.k === 'eff' && o.src === 'i/MGR_MINI_04' && o.c === 1);
  assert.deepEqual([strip.x, strip.y, strip.blend], [OX + DIGIT_X[3], OY + DIGIT_Y[4], 2], 'phase 3 strip at Digit_X[3], Digit_Y[4] (−91), blend 2');
});

test('P3-G4 calendar: byte0 ≠ 0 draws BOTH month slices; day cell at the 0xa8162.. tables', () => {
  const mk = (answer) => renderMiniGame(frame(createMiniGame(1, { answer })));
  const a = mk([0, 5, 1, 9]);
  const clips = a.filter((o) => o.k === 'effClip');
  assert.equal(clips.length, 1, 'byte0 == 0: one slice (b1)');
  assert.deepEqual([clips[0].x, clips[0].y, clips[0].w, clips[0].cx], [OX + MONTH_X[1], OY + MONTH_Y, 12, 12 * 5]);
  const cellA = a.find((o) => o.k === 'eff' && o.c === 0);
  assert.deepEqual([cellA.x, cellA.y, cellA.blend], [OX + DAY.firstX + 23 * 4, OY + DAY.firstY + 24 * 2, 3]);
  const b = mk([1, 2, 2, 3]).filter((o) => o.k === 'effClip');
  assert.deepEqual(b.map((o) => [o.x, o.cx]), [[OX + MONTH_X[0], 12], [OX + MONTH_X[1], 24]], 'byte0 ≠ 0: tens slice at X[0] then ones at X[1] (0x79448 → 0x79274)');
  const z = mk([0, 0, 0, 0]).find((o) => o.k === 'eff' && o.c === 0);
  assert.equal(z.x, OX + DAY.firstX - 23, 'day 0 → col −1 (truncated division)');
  assert.ok(mk([0, 5, 1, 9]).some((o) => o.k === 'img' && o.src === 'i/MGR_GUI' && o.c === 0x1c && o.anchor === 0x24), 'the touch-build back button (GUI child 0x1c at W,H anchor 0x24)');
});

test('P3-G4 dialCell answer semantics untouched by the grid fix ((d+9)%10 @0x7b3c0)', () => {
  assert.deepEqual([2, 4, 6, 9].map(dialCell), [1, 3, 5, 8]);
});
});

// --- tests/rop3-collchildren-faithful.test.js ---
await __suiteDescribe("rop3-collchildren-faithful", async () => {
/** RoP3 CollMain children — char list + ending menu — and the HUD mission /
 *  minimap leaves, compared BYTE-AGAINST-BYTE with the pack-3 native image.
 *
 *  Native source: .analysis/rop3/native/guest3.arm32 (VA == file offset in
 *  .text; GOT base 0xa6900). Fixture tests/fixtures/rop3-collchildren-faithful/
 *  words.json was DUMPED from that binary (never typed); this suite re-reads
 *  every pinned word at its pinned address (fixture must equal the binary),
 *  hand-decodes the load-bearing immediates, and only then compares the port
 *  (src/render/rop3/{collection,secondary,hud}.js + src/app.js wiring) against
 *  the NATIVE — never against itself. PC+8 applied on both dispatches here:
 *  CollMain_select @0x8cc70 and MissionMenu_KeyPressed @0x86fd0 (the addls+4
 *  slot is the DEFAULT, not case 0). No image was opened anywhere; src/ and
 *  tests/headless/ untouched — defects are pinned GREEN with fix-means lines.
 *
 *  Headline: the port's ending count MATCHES the native (30 = 30) and its
 *  touch model matches; the ending RENDER model diverges (per-cell text vs
 *  per-cell art, bank-zone rects vs the 25/182+27/30 grid, missing dot and
 *  footer). The char child has the right acts/page plan pinned in
 *  secondary.js but the collection view resolves NO char taps. The mission
 *  child (model) matches everywhere; the collection view resolves no mission
 *  taps. Every minimap leaf value matches.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => {
  // .text: VA == file offset (identity segment); GOT/data at VA-0x1000 from 0xa67f0.
  const off = va >= 0xa67f0 ? va - 0x1000 : va;
  return P3BIN.readUInt32LE(off);
};
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-collchildren-faithful', 'words.json'), 'utf8'));


const W = (k) => FIX.words[k];
const B = (k) => FIX.branches[k];

/* ============ 1. the fixture IS the binary (every value, with address) ======= */

test('fixture: all 256 pinned words equal the native bytes at their addresses', () => {
  let n = 0;
  for (const [key, ent] of Object.entries(FIX.words)) {
    assert.equal(u32(parseInt(ent.addr, 16)), parseInt(ent.word, 16),
      `${key} @${ent.addr}`);
    n += 1;
  }
  assert.ok(n >= 240, `full word set pinned (got ${n})`);
});

test('fixture: every pinned branch/bl target recomputes from the binary', () => {
  for (const [key, ent] of Object.entries(FIX.branches)) {
    assert.equal(branchTarget(parseInt(ent.addr, 16)), parseInt(ent.target, 16),
      `${key} @${ent.addr}`);
  }
  for (const [key, ent] of Object.entries(FIX.missionKeySlots)) {
    assert.equal(branchTarget(parseInt(ent.slot, 16)), parseInt(ent.target, 16),
      `mission key ${key}`);
  }
  // GOT identities used by the decodes below — the fixture value must equal
  // the [0xa6900 + off] word in the image itself (not just its own claim).
  const GOT_OFF = {
    endMenu: 0x9bc, lcdG: 0x934, iEndingCnt: 0x598, iCharCnt: 0xc2c,
    iOpenMission: 0x890, enAbledCharIdx: 0xa18, iMnMapMotIdx: 0xac4,
    isMipimapOn: 0x57c,
  };
  for (const [k, off] of Object.entries(GOT_OFF)) {
    assert.equal(u32(0xa6900 + off), parseInt(FIX.got[k].val, 16), `GOT ${k}`);
  }
  assert.equal(FIX.got.endMenu.val, '0xbf328');
  assert.equal(FIX.got.lcdG.val, '0xbc1d4');
  assert.equal(FIX.got.iEndingCnt.val, '0xbf312');
  assert.equal(FIX.got.iCharCnt.val, '0xbf35e');
  assert.equal(FIX.got.iOpenMission.val, '0xbf29c');
  assert.equal(FIX.got.enAbledCharIdx.val, '0xb2d14');
  assert.equal(FIX.got.iMnMapMotIdx.val, '0xbf2cc');
  assert.equal(FIX.got.isMipimapOn.val, '0xbf24e');
});

/* ============ 2. hand-decoded ARM encodings (words -> meaning) ============== */

const mov = (rd, val) => ((0xe3a00000 | (rd << 12) | (val & 0xff)) >>> 0);
const subImm = (rd, rs, imm) => ((0xe2400000 | (rs << 16) | (rd << 12) | (imm & 0xfff)) >>> 0);

test('hand-decode: ending menu = 3 rows x 7 cols, TOTAL 30, 21 per page (IMMEDIATE)', () => {
  assert.equal(u32(0x8c728), mov(1, 3), 'mov r1,#3 @0x8c728 (rows)');
  assert.equal(u32(0x8c72c), mov(2, 7), 'mov r2,#7 @0x8c72c (cols)');
  assert.equal(u32(0x8c734), 0xe3a0301e, 'mov r3,#0x1e @0x8c734 (setMenu total = 30)');
  assert.equal(branchTarget(0x8c738), 0x7745c, 'MenuFrame_setMenu');
  assert.equal(u32(0x8c740), mov(1, 0x15), 'mov r1,#0x15 @0x8c740 (setPage 21)');
  assert.equal(branchTarget(0x8c748), 0x775f0, 'MenuFrame_setPage');
  // The WRITER gate agrees: setSwitchEndOn refuses id > 0x1d (29).
  assert.equal(u32(0x4f45c), 0xe350001d, 'cmp r0,#0x1d @0x4f45c');
  assert.equal(branchTarget(0x4f468), 0x4f470, 'bls @0x4f468');
  // The READER stops where the port stops: EndingMenu_drawBg guards every cell
  // with menu[2] (total = 30) before calling getSwitchEnd/drawIcon.
  assert.equal(u32(0x8cef4), 0xe1d130f2, 'ldrsh r3,[r1,#2] @0x8cef4 (idx < total)');
  assert.equal(branchTarget(0x8cf04), 0x4ce30, 'bl getSwitchEnd @0x8cf04');
});

test('hand-decode: mission = 3x5 total 20 page 15; char = count x 1 page 7, ids 0..9', () => {
  assert.equal(u32(0x8796c), mov(1, 3), 'mov r1,#3 @0x8796c');
  assert.equal(u32(0x87970), mov(2, 5), 'mov r2,#5 @0x87970 (cols)');
  assert.equal(u32(0x87978), mov(3, 0x14), 'mov r3,#0x14 @0x87978 (total 20)');
  assert.equal(u32(0x87984), mov(1, 0xf), 'mov r1,#0xf @0x87984 (setPage 15)');
  assert.equal(u32(0x4d040), 0xe3520305, 'cmp r2,#0x14000000 @0x4d040 (getOpenMissionCnt over 20)');
  // Char list: rows = enabled count, cols = 1, setPage 7; ids bound at 10.
  assert.equal(u32(0x34034), 0xe20010ff, 'and r1,r0,#0xff @0x34034 (rows = count)');
  assert.equal(u32(0x34040), mov(2, 1), 'mov r2,#1 @0x34040 (cols = 1: a ROW LIST, not a grid)');
  assert.equal(u32(0x34050), mov(1, 7), 'mov r1,#7 @0x34050 (setPage 7)');
  assert.equal(u32(0x4ca14), 0xe350040a, 'cmp r0,#0xa000000 @0x4ca14 (scan ids 0..9 -> stop at 10)');
  assert.equal(branchTarget(0x3402c), 0x4c98c, 'bl GameData_getCountEnableChar @0x3402c');
});

test('hand-decode: percent leaves — mission (CX-0x6b,CY-0x32)/20, ending /30, char CY-0x33/100', () => {
  const sub = subImm;
  // MissionMenu_drawMission out-of-game arm @0x87754..0x8779c:
  assert.equal(u32(0x87778), sub(0, 0, 0x6b), 'sub r0,r0,#0x6b @0x87778 (x = CX-0x6b)');
  assert.equal(u32(0x87780), sub(1, 1, 0x32), 'sub r1,r1,#0x32 @0x87780 (y = CY-0x32)');
  assert.equal(u32(0x87760), mov(2, 0x14), 'mov r2,#0x14 @0x87760 (denominator 20)');
  assert.equal(branchTarget(0x8779c), 0x8ccc0, 'bl CollMain_drawPercent @0x8779c');
  assert.equal(u32(0x8782c), 0x890, 'literal GOT-offset 0x890 @0x8782c (_iOpenMission numerator)');
  // EndingMenu_drawBg percent: same origin, denominator 30, numerator _iEndingCnt.
  assert.equal(u32(0x8ce38), sub(2, 2, 0x6b), 'sub r2,r2,#0x6b @0x8ce38');
  assert.equal(u32(0x8ce40), sub(1, 1, 0x32), 'sub r1,r1,#0x32 @0x8ce40');
  assert.equal(u32(0x8ce60), mov(2, 0x1e), 'mov r2,#0x1e @0x8ce60 (denominator 30)');
  assert.equal(branchTarget(0x8ce68), 0x8ccc0, 'bl CollMain_drawPercent @0x8ce68');
  // CharMenu_Render percent: CX-0x6b but y = CY-0x33 (one HIGHER) and denom 100.
  assert.equal(u32(0x33f94), 0xe2411033, 'sub r1,r1,#0x33 @0x33f94 (CY-0x33 — NOT 0x32)');
  assert.equal(u32(0x33f98), 0xe240006b, 'sub r0,r0,#0x6b @0x33f98');
  assert.equal(u32(0x33fb4), mov(2, 0x64), 'mov r2,#0x64 @0x33fb4 (denominator 100)');
  assert.equal(branchTarget(0x33fb8), 0x8ccc0, 'bl CollMain_drawPercent @0x33fb8');
  // The mission numerator is an s8 read of _iOpenMission; its slot:
  assert.equal(W('mission.pct_bl').addr, '0x8779c');
});

/* ============ 3. PC+8 dispatch: CollMain_select row order PROVEN ============ */

test('CollMain_select @0x8cc68: PC+8 table (0 Char, 1 Keyword, 2 Ending, 3 Mission); +4 slot is the DEFAULT', () => {
  assert.equal(u32(0x8cc6c), 0xe3500003, 'cmp r0,#3 @0x8cc6c (4 rows)');
  assert.equal(u32(0x8cc70), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x8cc70 -> table base 0x8cc78 = PC+8');
  assert.equal(branchTarget(0x8cc74), 0x8cc90, 'DEFAULT (+4 slot) -> @0x8cc90 mvn r0,#4 -> keyPressPopupMsg, NOT case 0');
  assert.equal(branchTarget(0x8cc98), 0x7759c, 'b MenuFrame_keyPressPopupMsg @0x8cc98');
  assert.equal(u32(0x8cc90), 0xe3e00004, 'mvn r0,#4 @0x8cc90 (default = -5 popup msg)');
  const arms = [0x8cc78, 0x8cc7c, 0x8cc80, 0x8cc84].map(branchTarget);
  const calls = {
    CharMenu: B('collmain.row0_bl_charmenu').target,
    KeywordMenu: B('collmain.row1_bl_keyword').target,
    EndingMenu: B('collmain.row2_bl_ending').target,
    MissionMenu: B('collmain.row3_bl_mission').target,
  };
  assert.equal(calls.CharMenu, '0x34064');
  assert.equal(calls.KeywordMenu, '0x6c94c');
  assert.equal(calls.EndingMenu, '0x8c754');
  assert.equal(calls.MissionMenu, '0x87998');
  // Each arm is mov r0,#1 then bl -> the four OnMsgOpen(1) targets, in row order.
  assert.equal(arms[0], 0x8ccb4, 'case 0 -> 0x8ccb4');
  assert.equal(branchTarget(0x8ccb8), 0x34064, 'row0 = CharMenu_OnMsgOpen');
  assert.equal(arms[1], 0x8cca8, 'case 1 -> 0x8cca8');
  assert.equal(branchTarget(0x8ccac), 0x6c94c, 'row1 = KeywordMenu_OnMsgOpen');
  assert.equal(arms[2], 0x8cc9c, 'case 2 -> 0x8cc9c');
  assert.equal(branchTarget(0x8cca0), 0x8c754, 'row2 = EndingMenu_OnMsgOpen');
  assert.equal(arms[3], 0x8cc88, 'case 3 -> 0x8cc88');
  assert.equal(branchTarget(0x8cc8c), 0x87998, 'row3 = MissionMenu_OnMsgOpen');
  // Port routes, compared with the NATIVE table order (this closes the census
  // "UNPROVEN" caveat — the row ORDER is byte-proven here, first time).
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.leaf),
    ['CharMenu', 'KeywordMenu', 'EndingMenu', 'MissionMenu']);
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.row), [0, 1, 2, 3]);
  // Row titles Text(5, 0xd+row) @0x8d70c vs port titles.
  assert.equal(u32(0x8d70c), 0xe285100d, 'add r1,r5,#0xd @0x8d70c (title id = 0xd+row)');
  assert.equal(ROP3_COLLMAIN.titles.bank, 5);
  assert.equal(ROP3_COLLMAIN.titles.firstId, 0xd);
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.titleId), [0xd, 0xe, 0xf, 0x10]);
});

/* ============ 4. ending child, one-for-one (the headline deliverable) ======= */

test('ending child: count/grid/touch MATCH the native (port total 30 = native 30)', () => {
  assert.equal(ROP3_ENDING_MENU.total, 30, 'port ending count vs mov r3,#0x1e @0x8c734');
  assert.equal(ROP3_ENDING_MENU.rows, 3);
  assert.equal(ROP3_ENDING_MENU.cols, 7);
  assert.equal(ROP3_ENDING_MENU.perPage, 21);
  assert.equal(ROP3_ENDING_MENU.pages, 2); // 21 + 9
  // Touch: grid 15003..15023, base act-15003, arrows 15001/15002, 15000 -> -16.
  assert.equal(W('ending.touch_range_cmp').word, '0xe3520705');
  assert.equal(u32(0x8c6b8), 0xe2844065, 'add r4,r4,#0x65 @0x8c6b8 (15003 + 101 = 15104 = 59*256)');
  assert.equal(ROP3_ENDING_MENU.cell0Act, 15003);
  assert.equal(ROP3_ENDING_MENU.closeAct, 15000);
  assert.equal(ROP3_ENDING_MENU.arrowUpAct, 15001);
  assert.equal(ROP3_ENDING_MENU.arrowDownAct, 15002);
  // Page rule (MenuFrame getStartIdxPage via curSel<21?0:21 @0x8c6f4..0x8c6d4):
  const w0 = endingWindow(0);
  assert.equal(w0.cells.length, 21, 'page 1 = 21 cells');
  const w2 = endingWindow(25);
  assert.deepEqual([w2.page, w2.start, w2.cells.length], [2, 21, 9], 'tail page = 9 (30 - 21)');
  // Tap legs identical to EndingMenu_checkTouchPoint @0x8c614:
  assert.equal(endingTapOutcome(15000, { cursor: 5 }).key, -16);
  assert.equal(endingTapOutcome(15001, { cursor: 5 }).key, -1);
  assert.equal(endingTapOutcome(15002, { cursor: 5 }).key, -2);
  assert.equal(endingTapOutcome(15003, { cursor: 5 }).to, 0, 'off-cursor tap moves only');
  assert.equal(endingTapOutcome(15008, { cursor: 5 }).key, -5, 'on-cursor tap confirms');
  assert.equal(branchTarget(0x8e1d8), 0x8c338, 'native -5 -> EndDscMenu_OnMsgOpen @0x8c338');
  assert.equal(endingTapOutcome(15008, { cursor: 5 }).to.includes('EndDscMenu'), true);
  assert.equal(branchTarget(0x8e1e0), 0x8e05c, 'native -16 -> CollMain_OnMsgOpen @0x8e05c');
  assert.equal(endingTapOutcome(15023, { cursor: 25 }).kind, 'ignore', 'idx >= total ignored (@0x8c6cc ble tail)');
  // Render gate CONSTANT-RAM _iGmPaperSprMot == 0x11 @0x8d1b8 (slot 0xbcd4d):
  assert.equal(u32(0x8d1b8), 0xe3530011, 'cmp #0x11 @0x8d1b8');
  assert.equal(FIX.got.iGmPaperSprMot.val, '0xbcd4d');
  // Header text ids: subtitle Text(5,0xa) @0x8d1f8, section labels Text(5,0x14+sec) @0x8d100:
  assert.equal(u32(0x8d1f8), mov(1, 0xa), 'mov r1,#0xa @0x8d1f8');
  assert.equal(u32(0x8d100), 0xe2811014, 'add r1,r1,#0x14 @0x8d100');
  assert.deepEqual(ROP3_ENDING_MENU.sectionLabels, { bank: 5, firstId: 0x14 });
});

test('ending child RENDER model MATCHES native (pins moved forward)', () => {
  // The native per-cell arms (EndingMenu_drawIcon @0x8c880):
  assert.equal(u32(0x8c8d0), 0x13a0100d, 'movne r1,#0xd @0x8c8d0 (cursor-selected gbm child, _cGMImage)');
  assert.equal(u32(0x8c8d4), 0x03a0100b, 'moveq r1,#0xb @0x8c8d4 (plain gbm child)');
  assert.equal(FIX.got.cGMImage_drawIcon.val, '0xbcc14');
  assert.equal(u32(0x8c918), 0xe2811006, 'add r1,#6 @0x8c918 — locked arm = 4x4 dot');
  assert.equal(u32(0x8c91c), 0xe2822008, 'add r2,#8 @0x8c91c');
  assert.equal(u32(0x8cb38), 0x00565149, 'literal 0x565149 @0x8cb38 (dot colour)');
  // The native draw grid (EndingMenu_drawBg): x0 = CX-0x61, pitch 27 to the
  // sentinel x = CX+0x41 (7 columns), y0 = CY-0x12, row pitch 30:
  assert.equal(u32(0x8cec0) & 0xfff, 0x61, 'sub r8,r8,#0x61 @0x8cec0 (draw x0 = 25)');
  assert.equal(u32(0x8cebc) & 0xfff, 0x41, 'add sb,r8,#0x41 @0x8cebc (sentinel 161)');
  assert.equal(u32(0x8cedc) & 0xfff, 0x1b, 'pitch 27 @0x8cedc');
  assert.equal(u32(0x8ce7c) & 0xfff, 0x12, 'sub #0x12 @0x8ce7c (draw y0 = CY-18)');
  assert.equal(u32(0x8cfa8) & 0xfff, 0x1e, 'row pitch 30 @0x8cfa8');
  const zones = [];
  for (let i = 0; i < 21; i += 1) {
    zones.push({ act: 15003 + i, absX1: 18, absY1: 178, absX2: 44, absY2: 206 });
  }
  const decodedMM = { pages: { 0xd: { zones } } };
  const plan = describeEndingGalleryDraw({
    CX: 120, CY: 200,
    decodedMM, cursor: 5,
    getEndSwitch: (i) => i === 0 || i === 1,
    getEndTitle: (i) => `T${String(i)}`,
    texts: () => 'x',
  });
  // (a) NATIVE: per-cell draws gbm ART only (child 0xb plain, 0xd on cursor);
  // the title/summary text exists ONLY in the footer for the selected cell
  // (@0x8d024 getEndTitle, @0x8d080/84 panel line, locked -> Text(5,0x12) @0x8d168).
  const cellGbm = plan.ops.filter((o) => o.kind === 'gbm' && (o.child === 0xb || o.child === 0xd));
  assert.equal(cellGbm.length, 2, 'native: one gbm art op per UNLOCKED cell');
  assert.equal(cellGbm[0].record, '_cGMImage');
  assert.equal(cellGbm[0].child, 0xb);
  const footerTitle = plan.ops.find((o) => o.kind === 'title');
  assert.ok(footerTitle, 'title text is in the footer panel');
  // move back means: emit text op on every unlocked cell and omit footer title
  // (b) NATIVE: cell rect is native draw origin (CX-0x61 = 23 for CX=120) / pitch 27 / y (CY-0x12 = 182) / pitch 30.
  assert.equal(cellGbm[0].x, 120 - 0x61, 'native: draw grid CX-0x61, not bank-zone proxy 18');
  assert.equal(cellGbm[0].y, 200 - 0x12, 'native: draw grid CY-0x12');
  // move back means: use bank-zone proxy rects (x=18, y=178) for cell coordinates
  // (c) NATIVE: locked cells emit 4x4 #565149 dot at (x+6, y+8).
  const dots = plan.ops.filter((o) => o.kind === 'dot');
  assert.equal(dots.length, 19, 'native: 19 locked cells emit dot op (21 - 2)');
  assert.equal(dots[0].w, 4);
  assert.equal(dots[0].h, 4);
  assert.equal(dots[0].rgb, '#565149');
  // move back means: locked cells emit no op
  // (d) NATIVE: percent/plate/scrollbar chrome ops modeled and CX/CY-derived.
  assert.ok(plan.ops.some((o) => o.kind === 'percent' && o.denom === 30 && o.x === 120 - 0x6b && o.y === 200 - 0x32), 'percent chrome');
  assert.ok(plan.ops.some((o) => o.kind === 'gbm' && o.child === 2 && o.x === 120 - 0x6e && o.y === 200 - 0x50), 'header plate chrome');
  assert.ok(plan.ops.some((o) => o.kind === 'scrollbar' && o.x === 120 + 0x69 && o.y === 200 - 0xc && o.len === 81), 'scrollbar chrome');
  // move back means: drop percent, plate, and scrollbar chrome ops
});

test('ending child: EndDsc buttons are PROVEN now (pins moved forward)', () => {
  assert.equal(u32(0x8bc4c), 0xe3e00002, 'mvn r0,#2 @0x8bc4c -> key -3 (act 15001 LEFT-pages the text)');
  assert.equal(u32(0x8bc40), 0xe3e00003, 'mvn r0,#3 @0x8bc40 -> key -4 (act 15002 RIGHT-pages)');
  assert.equal(u32(0x8bc34), 0xe3e0000f, 'mvn r0,#0xf @0x8bc34 -> -16 (act 15000 back)');
  const tap = ROP3_ENDDSC;
  assert.deepEqual(tap.buttonActs, [15001, 15002], 'port knows the acts');
  // Native actions: 15001 -> -3 @0x8bc4c, 15002 -> -4 @0x8bc40
  assert.equal(endDscTapOutcome(15001).key, -3, '15001 -> key -3 left-page');
  assert.equal(endDscTapOutcome(15002).key, -4, '15002 -> key -4 right-page');
  assert.equal(endDscTapOutcome(15000).key, -16, '15000 -> key -16 back');
  // move back means: return unproven routes or null for 15001/15002
  assert.equal(tap.strings.hintSkip, 3);
  assert.equal(W('ending.bl_setmenu').addr, '0x8c738'); // sanity anchor
});

/* ============ 5. char child ================================================= */

test('char child: acts + pages + confirm MATCH secondary.js; reader stops at 10 ids', () => {
  // OOG acts from CharMenu_checkTouchPoint: 0x3a80 + {0x18 cancel, 0x19 row0,
  // 0x1f rowEnd, 0x20 next, 0x21 prev}; in-game = +4 exactly.
  assert.equal(u32(0x33c60) & 0xfff, 0x18, 'cancel 15000 @0x33c60');
  assert.equal(u32(0x33c68) & 0xfff, 0x19, 'row0 15001 @0x33c68');
  assert.equal(u32(0x33c64) & 0xfff, 0x1f, 'rowEnd 15007 @0x33c64');
  assert.equal(u32(0x33c58) & 0xfff, 0x20, 'next 15008 @0x33c58');
  assert.equal(u32(0x33c5c) & 0xfff, 0x21, 'prev 15009 @0x33c5c');
  assert.deepEqual(ROP3_CHAR_ACTS.outGame,
    { cancel: 15000, row0: 15001, rows: 7, next: 15008, prev: 15009 });
  assert.deepEqual(ROP3_CHAR_ACTS.inGame,
    { cancel: 15004, row0: 15005, rows: 7, next: 15012, prev: 15013 },
    'errata §3: every leaf carries both sets, offset by exactly 4 (@0x33d68..0x33d7c +0x1c..0x25)');
  // Confirm -5 -> CharInfoMenu_OnMsgOpen; -16 -> CollMain (out-of-game).
  assert.equal(branchTarget(0x33ecc), 0x329c4, 'b CharInfoMenu_OnMsgOpen @0x33ecc');
  assert.equal(branchTarget(0x33f10), 0x8e05c, 'b CollMain_OnMsgOpen @0x33f10');
  assert.equal(u32(0x33df4), 0xe3e00004, 'mvn r0,#4 @0x33df4 (-5 on the cursor row)');
  // Page flip OOG: curSel < 7 -> page 0x10, else 0x11 (CharMenu_OnMsgOpen
  // @0x34110..0x34144); in-game: setPage(3) + attach 4 / 5 @0x34148..0x341a8.
  assert.equal(u32(0x34128), mov(0, 0x11), 'mov r0,#0x11 @0x34128');
  assert.equal(u32(0x34138), mov(0, 0x10), 'mov r0,#0x10 @0x34138');
  assert.equal(u32(0x34148), mov(0, 3), 'mov r0,#3 @0x34148 (in-game base page)');
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.outGame.pages({ charCur: 6 }), [0x10]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.outGame.pages({ charCur: 7 }), [0x11]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.inGame.pages({ charCur: 6 }), [3, 4]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.inGame.pages({ charCur: 7 }), [3, 5]);
  assert.equal(ROP3_LEAF_PAGE_TABLE.CharMenu.inGame.runtimePaging, 'detach+attach');
  // Reader: _enAbledCharIdx (u8, 12 B) built over ids 0..9 (bound @0x4ca14);
  // each row id feeds getCharName/getCharJob/getSwitchChar (@0x33690/9c/c8).
  assert.equal(branchTarget(0x33690), 0x6a67c);
  assert.equal(branchTarget(0x336c8), 0x4c92c);
  assert.equal(branchTarget(0x33cd8), 0x33460, 'bl CharMenu_selChar @0x33cd8 (off-cursor tap)');
  // Native page arrows land ABSOLUTE: next -> selChar(perPage)=7, prev ->
  // selChar(perPage-1)=6 (@0x33dc0 ldrsb [r3,#6]; @0x33d10 sub #1):
  assert.equal(u32(0x33d10), 0xe2400001, 'sub r0,r0,#1 @0x33d10 (prev row = perPage-1)');
  // List face (_sprCharMenu): x = CX+0xf, y = CY+0x28 plus 0xb out-of-game
  // (the portrait idiom: add #0x28, then addeq #0xb after the _bInGame test —
  // OOG face is CY+0x33, NOT CY+0xb), action 20 / 21-on-cursor:
  assert.equal(u32(0x33808), 0xe28cc028, 'add ip,ip,#0x28 @0x33808 (face y = CY+0x28)');
  assert.equal(u32(0x33818), 0x028cc00b, 'addeq ip,ip,#0xb @0x33818 (OOG face y += 0xb)');
  assert.equal(u32(0x33834), 0xe28ee00f, 'add lr,lr,#0xf @0x33834 (face x = CX+0xf)');
  assert.equal(u32(0x33a40), 0x03a02014, 'moveq r2,#0x14 @0x33a40 (action 20)');
  assert.equal(u32(0x33a44), 0x13a02015, 'movne r2,#0x15 @0x33a44 (action 21 on cursor)');
  assert.equal(W('char.face_y_oog_add').word, '0x028cc00b', 'fixture carries the OOG add');
});

test('char child FAITHFUL (pins moved forward)', () => {
  // (a) charTapOutcome per @0x33c0c:
  // idx = (curSel<7?0:7)+act-15001, off-cursor selChar, equal -> -5, arrows -> 7 / 6
  assert.equal(charTapOutcome(15000, { cursor: 0 }).key, -16);
  assert.equal(charTapOutcome(15001, { cursor: 3 }).to, 0, 'off-cursor tap moves cursor');
  assert.equal(charTapOutcome(15001, { cursor: 0 }).key, -5, 'on-cursor tap confirms (-5)');
  assert.equal(charTapOutcome(15008, { cursor: 0 }).to, 7, 'next arrow lands absolute at 7');
  assert.equal(charTapOutcome(15009, { cursor: 7 }).to, 6, 'prev arrow lands absolute at 6');
  // move back means: no charTapOutcome or non-absolute arrow transitions
  // (b) The char percent is (CX-0x6b, CY-0x33) / 100 — a DIFFERENT y-sub and
  //  denominator than mission/ending (CY-0x32 /20/30, proven in test 2)
  assert.equal(u32(0x33f94), 0xe2411033, 'CY-0x33 @0x33f94 — the mission claim must NOT be reused here');
  assert.deepEqual(charPercentXY(120, 200), { x: 13, y: 149 });
  assert.deepEqual(charPercentXY(180, 240), { x: 73, y: 189 });
  assert.equal(ROP3_CHAR_MENU.percent.denom, 100);
  // move back means: reuse mission percent (CY-0x32, denom 20)
  // (c) List geometry (drawBg @0x334ac, pinned above):
  //  x0 = CX-0x6f, job column +0x2b, y0 = CY-0xf in / CY-0x1b out, row pitch 20
  assert.equal(u32(0x33528) & 0xfff, 0x6f, 'x0 = CX-0x6f @0x33528');
  assert.equal(u32(0x335b8) & 0xfff, 0x2b, 'job +0x2b @0x335b8');
  assert.equal(u32(0x33664) & 0xfff, 0x14, 'row pitch 20 @0x33664');
  const plan = describeCharDraw({ CX: 120, CY: 200, cursor: 0, inGame: false });
  assert.equal(plan.ops.find((o) => o.kind === 'row').x, 120 - 0x6f);
  assert.equal(plan.ops.find((o) => o.kind === 'face').x, 120 + 0xf);
  assert.equal(plan.ops.find((o) => o.kind === 'face').y, 200 + 0x33,
    'OOG face y = CY+0x28+0xb (@0x33808/@0x33818) — move back means CY+0xb (40 px high)');
  const planIg = describeCharDraw({ CX: 120, CY: 200, cursor: 0, inGame: true });
  assert.equal(planIg.ops.find((o) => o.kind === 'face').y, 200 + 0x28, 'IG face y = CY+0x28');
  assert.equal(planIg.ops.find((o) => o.kind === 'face').action, 21, 'cursor face draws action 21');
  // move back means: describeCharDraw unmodeled
  // (d) CharInfo detail paint is BUILT (pins moved: old `assert.throws(
  //     () => paintCharInfoPlan(), /CharInfoMenu/)` fail-closed-by-name ->
  //     new built plan + pixel proof; the missing-sink throw below stays).
  const ciPlan = describeCharInfoDraw({
    CX: 120, CY: 200, inGame: false, charId: 0, selected: 0,
    getCharName: () => 'N', getCharSex: () => 0, getCharAge: () => 30, getCharJob: () => 'J',
    getCharHeight: () => 175, getProfileSubect: () => 'P', getSwitchProfile: () => 1,
    texts: (b, i) => `B${b}:${i}`,
  });
  assert.deepEqual([ciPlan.top.x, ciPlan.top.y, ciPlan.top.w, ciPlan.top.h], [120 - 0x70, 200 - 0x26 - 12, 153, 39], 'panel1 @0x32c18/0x32c1c + OOG -12 @0x32c0c');
  assert.deepEqual([ciPlan.bottom.x, ciPlan.bottom.y, ciPlan.bottom.w, ciPlan.bottom.h], [120 - 0x70, 200 + 0x76 - 12, 153, 20], 'panel2 @0x32ed0/0x32ecc');
  assert.equal(charInfoTapOutcome(15000, { inGame: false }).key, -16, 'cancel OOG 15000 -> -16 (0x3a80+0x18 @0x3242c, mvn @0x324d4) — any-touch-close refuted');
  assert.equal(charInfoTapOutcome(15024, { inGame: false }).kind, 'none', 'an unlisted act does NOT close');
  assert.throws(() => paintCharInfoPlan(), /CharInfoMenu/, 'the sink guard still fails closed (malformed input)');
  // move back means: paintCharInfoPlan painting guessed art pixels — gbm/sprite
  // ops stay origin markers, panels paint only the decoded 0xdfdfdf fill
});

test('S12-K01 (KEEP-NATIVE): KeywordMenu_drawBg overwrites highlight color with 0x353535 (@0x6c474) and passes len-1 (@0x6c48c)', () => {
  const st = nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 2, categoryOf: () => 0 });
  const textWidth = (s) => String(s).length * 7;
  const textLen = (s) => rop3TextByteLen(String(s));
  for (const [miniMapIdx, expectedHighlight] of [[5, 0xcea35d], [2, 0x959595]]) {
    const calls = describeRoP3KeywordNative({
      st, inGame: false, paperMot: 0xd,
      lcd: { W: 240, H: 400, CX: 120, CY: 200 },
      getSwitchKeyword: () => 2,
      roomOf: () => 5,
      charOf: () => 1,
      miniMapIdx,
      keyCnt: 1,
      textWidth,
      textLen,
      textOf: (k) => (k === 'RoomTitle:5' ? '현관' : (k === 'CharName:1' ? '주인공' : 'KW')),
      maxFrame: () => 4,
    });
    const idxDraw = calls.findIndex((c) => c[0] === 'HF_DrawItemTextAnchorH2');
    assert.ok(idxDraw >= 2, 'HF_DrawItemTextAnchorH2 emitted for KeywordMenu location/owner footer');
    assert.deepEqual(calls[idxDraw - 2], ['HF_SetColor', expectedHighlight], `room match computes 0x${expectedHighlight.toString(16)} (@0x6c3c4)`);
    assert.deepEqual(calls[idxDraw - 1], ['HF_SetColor', 0x353535], 'immediately clobbered with 0x353535 (@0x6c470..@0x6c474)');
    const str = '현관/주인공';
    assert.equal(calls[idxDraw][8], rop3TextByteLen(str) - 1, 'sub ip, r0, #1 passes CP949 byte length - 1 (@0x6c48c)');
  }
});

/* ============ 6. collection-view wiring in app.js (pins moved forward) ===== */

test('host collection view: char child taps and page swap wired (pins moved forward)', () => {
  const collSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'collection-front.js'), 'utf8');
  const nbSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'notebook.js'), 'utf8');
  // The HUB tap itself is wired and correct (CollMain cursor model):
  assert.equal(collMainTapOutcome(15003, { cursor: 0 }).to, 2, 'hub row act moves cursor to row 2');
  assert.equal(collMainTapOutcome(15003, { cursor: 2 }).route.leaf, 'EndingMenu', 'row2 confirm routes to EndingMenu');
  // CharMenu swaps 0x10/0x11 by curSel >= perPage (7) (@0x34124..0x34144). The
  // host now runs the Unicorn-verified native machines (CharMenu_checkTouchPoint
  // @0x33c0c = nbCharTap, EndingMenu_checkTouchPoint @0x8c614 = nbEndingTap —
  // tests/rop3-parity-notebook.test.js) instead of the earlier port helpers.
  // [S12-06] The stu page is explicit state set by CharMenu_OnMsgOpen @0x34110-
  // @0x34144 and moved ONLY by the touch arms (@0x33e0c / @0x33d30); deriving
  // it from curSel every tap silently corrected the original stale-page bug.
  // [S12-V01] The page map moved into rop3CollTouchPage so a queued pointer act
  // can be bound to the page it was resolved against; it still reads the same
  // explicit CharMenu page.
  const pageFnStart = collSrc.indexOf('function rop3CollTouchPage');
  assert.ok(pageFnStart > 0);
  const pageFn = collSrc.slice(pageFnStart, collSrc.indexOf('function setCollViewChar', pageFnStart));
  assert.match(pageFn, /CharMenu: cs\.charTouchPage \?\? 0x10/);
  assert.ok(/const page = rop3CollTouchPage\(cs\)/.test(collSrc), 'the tap path resolves its page through the shared stu-page helper');
  const charTapStart = collSrc.indexOf('function collTapChar(');
  assert.ok(charTapStart > 0);
  const charTap = collSrc.slice(charTapStart, collSrc.indexOf('function collTapCharInfo', charTapStart));
  assert.match(charTap, /const out = nbCharTap\(cs\.char, act\);/, 'CharMenu acts resolved via the native nbCharTap');
  assert.match(collSrc, /CharMenu: collTapChar,/, 'the collection tap table dispatches CharMenu to the native char arm');
  // The in-game twin (rop3NbTap, T_D_GM page 3 + 4/5) uses the same explicit
  // stu page: [3, charTouchPage], moved only by acts 15012/15013.
  const nbTapStart = nbSrc.indexOf('function rop3NbTap(');
  assert.ok(nbTapStart > 0);
  const nbTap = nbSrc.slice(nbTapStart, nbSrc.indexOf('function rop3LeafTap', nbTapStart));
  assert.match(nbTap, /\[3, nb\.charTouchPage \?\? 4\]/, 'in-game CharMenu scans the explicit attached page 4/5');
  assert.match(nbTap, /act === 15012\) nb\.charTouchPage = 5/, 'touch next attaches page 5 (@0x33ddc-@0x33dec)');
  assert.match(nbTap, /act === 15013\) nb\.charTouchPage = 4/, 'touch previous attaches page 4 (@0x33e18-@0x33e24)');
  const endTapStart = collSrc.indexOf('function collTapEnding(');
  assert.ok(endTapStart > 0);
  const endTap = collSrc.slice(endTapStart, collSrc.indexOf('function collTapEndDsc', endTapStart));
  assert.ok(endTap.includes('nbEndingTap(cs.end, act)'), 'ending gallery is wired (native EndingMenu_checkTouchPoint)');
  assert.match(collSrc, /ending: collTapEnding,/, 'the collection tap table dispatches the ending gallery');
  // Hub cite: ROP3_COLLMAIN.percent cites @0x8ccc0
  assert.match(ROP3_COLLMAIN.percent.cite, /@0x8ccc0/);
  // move back means: cite @0x8d244 in ROP3_COLLMAIN.percent
});

/* ============ 7. mission child (out-of-game), one-for-one ================== */

test('mission child: ROP3_MISSION matches the native words value-for-value', () => {
  assert.deepEqual(
    [ROP3_MISSION.cols, ROP3_MISSION.rows, ROP3_MISSION.total, ROP3_MISSION.perPage],
    [5, 3, 20, 15], 'mov r2,#5 / r3,#0x14 / r1,#0xf @0x87970/78/84');
  // Grid (drawMission @0x873c4): x0 = CX-0x66, y0 = CY-0x12, pitch 40/27,
  // row sentinel CY+0x24 (all DEVICE-DERIVED; the port bakes the 120/200
  // absolutes — see the shift test for the deviation):
  assert.equal(u32(0x87558) & 0xfff, 0x66, 'x0 CX-0x66 @0x87558');
  assert.equal(u32(0x8752c) & 0xfff, 0x12, 'y0 CY-0x12 @0x8752c');
  assert.equal(u32(0x875bc) & 0xfff, 0x28, 'pitch x 40 @0x875bc');
  assert.equal(u32(0x875e0) & 0xfff, 0x1b, 'pitch y 27 @0x875e0');
  assert.equal(u32(0x87524) & 0xfff, 0x24, 'sentinel CY+0x24 @0x87524');
  assert.deepEqual([ROP3_MISSION.origin.x, ROP3_MISSION.origin.y], [18, 182], '= CX-0x66/CY-0x12 at the native halves');
  assert.deepEqual([ROP3_MISSION.stride.x, ROP3_MISSION.stride.y], [40, 27]);
  assert.equal(ROP3_MISSION.rowSentinelY, 236, 'CY+0x24 at 200 (add r3,fp,#0x24 @0x87524)');
  // Chrome: plate i/MGR_GM child 0x15 at (CX-0x6c, CY-0x51) @0x878b4..0x878d8;
  assert.equal(u32(0x878b4), mov(1, 0x15), 'child 0x15 @0x878b4');
  assert.equal(u32(0x878cc) & 0xfff, 0x6c, 'plate x @0x878cc');
  assert.equal(u32(0x878d4) & 0xfff, 0x51, 'plate y @0x878d4');
  assert.equal(FIX.got.cGUIImage_plate.val, '0xbcba8', 'i/MGR_GM record');
  const mplan = describeMissionDraw({
    inGame: false, cursor: 0, getSwitch: () => 0, texts: (b, i) => `B${b}:${i}`,
  });
  const mplate = mplan.ops.find((o) => o.kind === 'gbm');
  assert.deepEqual([mplate.child, mplate.x, mplate.y], [0x15, 120 - 0x6c, 200 - 0x51],
    'port plate child 0x15 at (CX-0x6c, CY-0x51) — move back means baked (54,149)');
  const mplanB = describeMissionDraw({
    inGame: false, cursor: 0, getSwitch: () => 0, texts: (b, i) => `B${b}:${i}`,
    CX: 160, CY: 240,
  });
  const mplateB = mplanB.ops.find((o) => o.kind === 'gbm');
  assert.deepEqual([mplateB.x, mplateB.y], [160 - 0x6c, 240 - 0x51], 'plate derives from live CX/CY');
  // Out-of-game subtitle Text(5,0xa) at CX-0x20 @0x87910..0x8792c:
  assert.equal(u32(0x87920) & 0xfff, 0x20, 'sub x CX-0x20 @0x87920 (port bakes 88 = 120-32)');
  assert.equal(ROP3_MISSION.subTitle.x, 88);
  // Percent un-baked and matching the native @0x87778..0x8779c:
  assert.deepEqual(missionPercentXY(120, 200), { x: 13, y: 150 });
  assert.deepEqual(missionPercentXY(180, 240), { x: 73, y: 190 });
  assert.equal(missionPercentXY(180, 240).x, 180 - 0x6b, 'x = CX - (literal #0x6b @0x87778)');
  assert.equal(missionPercentXY(180, 240).y, 240 - 0x32, 'y = CY - (literal #0x32 @0x87780)');
  // Scrollbar iff pageCount>1: (CX+0x68, CY-0xb, 63) @0x8762c/0x87628/0x87610:
  assert.equal(u32(0x8762c) & 0xfff, 0x68);
  assert.equal(u32(0x87628) & 0xfff, 0xb);
  assert.equal(u32(0x87610), mov(12, 0x3f), 'mov ip,#0x3f @0x87610 (len 63)');
  assert.deepEqual([ROP3_MISSION.scrollbar.x, ROP3_MISSION.scrollbar.y, ROP3_MISSION.scrollbar.len], [188, 189, 63]);
  // Panel (CX-0x6a, CY+0x44, 212, 60) + divider (…, CY+0x58, 212, 2 #4c4944)
  // + title (CX, CY+0x49) getMissionTitle(curSel) + dsc (CX-0x61, CY+0x60,
  // w 194); redaction readable = curSel<=4 || switch:
  assert.equal(u32(0x87700), 0xe3500004, 'cmp r0,#4 @0x87700');
  assert.equal(u32(0x877c0), mov(1, 0x18), 'mov r1,#0x18 @0x877c0 (Text(0,0x18) redacted)');
  assert.equal(u32(0x87728) & 0xfff, 0x61, 'dsc x CX-0x61 @0x87728');
  assert.equal(u32(0x87740) & 0xff, 0xc2, 'dsc w 0xc2 @0x87740');
  // Touch (checkTouchPoint @0x866d4): grid 15003..15017 via +0x65 base,
  // 15001 -> -1, 15002 -> -2, 15000 -> -16, cursor-model confirm:
  assert.equal(u32(0x866ec) & 0xfff, 0x29, 'top 15017 @0x866ec');
  assert.equal(u32(0x86720) & 0xfff, 0x65, 'base 15003 @0x86720');
  const mt = (a, c) => missionTapOutcome(a, { cursor: c });
  assert.equal(mt(15000, 3).key, -16);
  assert.equal(mt(15001, 3).key, -1);
  assert.equal(mt(15002, 3).key, -2);
  assert.equal(mt(15003, 3).to, 0, 'off-cursor moves the cursor only');
  assert.equal(mt(15006, 3).key, -5, 'on-cursor -> -5');
  assert.equal(mt(15017, 16).kind, 'ignore', '15+2 >= 20 tail @0x86760');
  assert.deepEqual(missionWindow(16).cells.map((c) => c.idx), [15, 16, 17, 18, 19],
    'tail page: 5 cells, row-break at total (@0x87574 ble tail)');
  // KeyProc (PC+8, table @0x86fd8 = 0x86fd0+8; DEFAULT = addls+4 @0x86fd4 ->
  // 0x870fc nothing — applied, this is the PC+8 trap slot):
  assert.equal(u32(0x86fd0), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x86fd0');
  assert.equal(branchTarget(0x86fd4), 0x870fc, '+4 slot (DEFAULT) -> nothing @0x870fc');
  assert.equal(FIX.missionKeySlots['-5'].target, '0x870fc', 'key -5 resolves NOTHING @0x87004 -> 0x870fc');
  assert.deepEqual([
    missionKeyOutcome(-16, { inGame: false }).to,
    missionKeyOutcome(-16, { inGame: true }).to,
    missionKeyOutcome(0x37, { inGame: false }).kind,
    missionKeyOutcome(0x37, { inGame: true }).kind,
  ], ['CollMain_OnMsgOpen(0)', 'GameFrame_SetElementFunc', 'ignore', 'close'],
    'arms @0x87114: 0x37 out-of-game IGNORED (@0x87120), -16 routes by _bInGame');
  assert.equal(missionKeyOutcome(-5, { inGame: true }).kind, 'nothing');
  assert.equal(missionKeyOutcome(-4, { inGame: true }).kind, 'keyLeftRight');
  assert.equal(missionKeyOutcome(-1, { inGame: true }).kind, 'keyUpDownRow');
  assert.equal(missionKeyOutcome(-1, { inGame: true, paperMoving: true }).kind, 'swallow');
});

test('mission child: NO in-game y-shift exists (a prior read of @0x878a0 corrected)', () => {
  // An earlier draft of this job claimed a native `mov r5,#6` in-game +6 shift
  // @0x878a0 and a port miss. FALSE: @0x8789c is `cmp r3,#0x11` (paper gate)
  // and @0x878a0 is `beq #0x878ac` — every chrome/grid y-value below is used
  // IDENTICALLY by both contexts (in-game adds the bar block, out-of-game the
  // subtitle + percent block; both fall through to the same grid/panel).
  assert.equal(u32(0x8789c), 0xe3530011, 'cmp r3,#0x11 @0x8789c (in-game paper-settle gate)');
  assert.equal(u32(0x878a0), 0x0a000001, 'beq #0x878ac @0x878a0 — NOT a shift');
  const mk = (inGame) => describeMissionDraw({
    inGame, cursor: 0, getSwitch: () => 0, texts: () => 'x',
    titleOf: () => 'T', dscOf: () => 'D', CX: 120, CY: 200,
  }).ops;
  const out = mk(false);
  const ing = mk(true);
  // Context-specific chrome matches the native arms:
  assert.ok(ing.some((o) => o.kind === 'fillBlend' && o.w === 92 && o.x === 74 && o.y === 155
    && o.rgb === '#a2a09d'), 'in-game bar (CX-0x2e,CY-0x2d,92,19) @0x87414..0x87420');
  assert.ok(ing.some((o) => o.kind === 'text' && o.x === 98 && o.y === 171),
    'in-game label t/T_GAME 1 (CX-0x22,CY-0x29) @0x87438/0x87448');
  assert.ok(!out.some((o) => o.w === 92), 'out-of-game: no bar @0x873e4 beq 0x87754');
  assert.ok(out.some((o) => o.kind === 'percent' && o.x === 13 && o.y === 150),
    'out-of-game percent (CX-0x6b,CY-0x32)/20 @0x87754..0x8779c');
  // Shared constants identical in both contexts (native: same words @0x8752c
  // /0x87558, @0x87660/0x87664, @0x87688/0x8768c, @0x876b8, @0x87724/0x87728):
  for (const ops of [out, ing]) {
    // PIN MOVED (was: o.x === 54 && o.y === 149): the baked (54,149) matched
    // no decode — native plate is child 0x15 @0x878b4 at (CX-0x6c @0x878cc,
    // CY-0x51 @0x878d4) = (12,119) at the native halves, both contexts.
    // Move back means: plate 42 px right and 30 px down of the native.
    assert.ok(ops.some((o) => o.kind === 'gbm' && o.child === 0x15 && o.x === 12 && o.y === 119),
      'plate (CX-0x6c,CY-0x51) both');
    assert.ok(ops.some((o) => o.y === 182 && o.w === 34), 'grid row 0 at CY-0x12 both');
    assert.ok(ops.some((o) => o.x === 14 && o.y === 268 && o.w === 212), 'panel both');
    assert.ok(ops.some((o) => o.x === 14 && o.y === 288 && o.h === 2), 'divider both');
    assert.ok(ops.some((o) => o.x === 120 && o.y === 273), 'detail title y CY+0x49 both');
    assert.ok(ops.some((o) => o.x === 23 && o.y === 296), 'dsc (CX-0x61,CY+0x60) both');
    assert.ok(ops.some((o) => o.kind === 'scrollbar' && o.x === 188 && o.y === 189), 'scrollbar both');
  }
  assert.equal(W('mission.render_beq').word, '0xa000001', 'fixture agrees: beq, not mov #6');
});

/* ============ 8. HUD leaves: mission + minimap ============================== */

test('HUD leaves: 15002 -> 0x37 mission, 15003 -> 0x39 minimap (KeyProc arms)', () => {
  assert.equal(ROP3_HUD_ACT_TO_KEY[15002], 0x37);
  assert.equal(ROP3_HUD_ACT_TO_KEY[15003], 0x39);
  assert.equal(branchTarget(0x510f4), 0x87998, 'MissionMenu_OnMsgOpen(1) @0x510f4 (mov r0,#1 @0x510f0)');
  assert.equal(branchTarget(0x51148), 0x86e04, 'MiniMap_OnMsgOpen(1) @0x51148 (mov r0,#1 @0x51144)');
  assert.match(ROP3_HUD_KEY_SEMANTICS[0x37].native, /@0x510f4/);
  assert.match(ROP3_HUD_KEY_SEMANTICS[0x39].native, /@0x51148/);
});

test('minimap leaf: every ROP3_MINIMAP value equals the native word (all match)', () => {
  const M = ROP3_MINIMAP;
  assert.equal(u32(0x86c20), 0xe3530011, 'render gate paper==0x11 @0x86c20');
  assert.equal(u32(0x86c04), 0xe3730001, 'cmn r3,#1 (_iMiniMapIdx==-1 -> OFF) @0x86c04');
  assert.equal(u32(0x8699c) & 0xfff, 0x6e, 'floor x CX-0x6e @0x8699c');
  assert.equal(u32(0x869a8) & 0xfff, 0x4e, 'floor y CY-0x4e @0x869a8');
  assert.deepEqual([M.mapFloor.x, M.mapFloor.y], [10, 122], '= CX-0x6e/CY-0x4e (record _cMiniFloorImg @0xbf250, anchor 9 @0x869a4)');
  assert.equal(u32(0x869e8) & 0xfff, 0x54, 'room title x CX-0x54 @0x869e8');
  assert.equal(u32(0x869ec) & 0xfff, 0x46, 'room title y CY-0x46 @0x869ec');
  assert.deepEqual([M.roomTitle.x, M.roomTitle.y], [36, 130]);
  assert.equal(u32(0x86bac), 0x003b352c, 'literal #3b352c @0x86bac');
  assert.equal(u32(0x86a1c) & 0xfff, 0x12, 'here sprite y CY+0x12 @0x86a1c');
  // [rop3-parity-minimap] CY + 0x12 = 200 + 18 = 218 (the old pin said 212 — an arithmetic slip; Unicorn-run drawMinimap agrees)
  assert.deepEqual([M.hereSprite.x, M.hereSprite.y, M.hereSprite.flags], [120, 218, 0x12],
    'record _cSprMiniMap @0xbf258+8, action _iMnMapMotIdx @0xbf2cc (GOT+0xac4)');
  assert.equal(u32(0x86a5c) & 0xfff, 0x6d, 'panel x CX-0x6d @0x86a5c');
  assert.equal(u32(0x86a60) & 0xfff, 0x5b, 'panel y CY+0x5b @0x86a60');
  assert.equal(u32(0x86a64) & 0xff, 0xd7, 'panel w 215 @0x86a64');
  assert.equal(u32(0x86a3c), mov(0xc, 0x27), 'panel h 39 @0x86a3c');
  assert.deepEqual([M.goalPanel.bg.x, M.goalPanel.bg.y, M.goalPanel.bg.w, M.goalPanel.bg.h], [11, 291, 215, 39]);
  assert.deepEqual([M.goalPanel.divider.x, M.goalPanel.divider.y, M.goalPanel.divider.w, M.goalPanel.divider.h], [11, 311, 215, 2]);
  assert.equal(u32(0x86a84) & 0xff, 0x6f, 'divider y CY+0x6f @0x86a84');
  assert.equal(u32(0x86aac), mov(1, 0xf), 'close child 0xf @0x86aac');
  assert.equal(u32(0x86aa0) & 0xff, 0x4e, 'close x CX+0x4e @0x86aa0');
  assert.deepEqual([M.close.x, M.close.y], [198, 279]);
  assert.equal(M.close.record, 'i/MGR_GUI', 'the close icon is _cGUIImage (ldr r1,=0x5a4 @0x86a9c), not _cGMImage');
  assert.equal(u32(0x86af0) & 0xff, 0x5f, 'goal title y CY+0x5f @0x86af0');
  assert.equal(u32(0x86b30) & 0xff, 0x74, 'goal dsc y CY+0x74 @0x86b30');
  assert.equal(u32(0x86b34) & 0xff, 0xd1, 'goal dsc w 209 @0x86b34');
  assert.deepEqual([M.goalPanel.title.x, M.goalPanel.title.y], [120, 295]);
  assert.deepEqual([M.goalPanel.dsc.x, M.goalPanel.dsc.y, M.goalPanel.dsc.w], [120, 316, 209]);
  // Goal -1 = chrome + two 8x2 dashes @0x86b4c..0x86b90 (CX-4, CY+0x65 / CY+0x79):
  assert.deepEqual([M.paperMot, M.paperSettle], [0x0f, 0x11]);
  assert.equal(u32(0x86b60) & 0xff, 4, 'dash x CX-4 @0x86b60');
  assert.equal(u32(0x86b64) & 0xff, 0x65, 'dash y1 CY+0x65 @0x86b64');
  assert.equal(u32(0x86b80) & 0xff, 0x79, 'dash y2 CY+0x79 @0x86b80');
  assert.equal(u32(0x86b68) & 0xff, 8, 'dash w 8 @0x86b68');
  // OFF popup: setPopupMsg(3, 2, 0x50) @0x86f18..0x86f24 (t/T_GAME 2):
  assert.equal(u32(0x86f18), mov(0, 3));
  assert.equal(u32(0x86f1c), mov(1, 2));
  assert.equal(branchTarget(0x86f24), 0x7750c, 'bl MenuFrame_setPopupMsg @0x86f24');
  // Visited/current: opening stamps setMiniMapSwitch(idx) and awards
  // setMissionSwitch(15,1) when all floors are on (@0x86efc gate idx<=42,
  // @0x86f70..0x86f78); current marker = here sprite action @0xbf2cc.
  assert.equal(u32(0x86efc), 0xe350002a, 'cmp r0,#0x2a @0x86efc (roomIdx <= 42)');
  assert.equal(branchTarget(0x86f78), 0x4eda4, 'bl setMissionSwitch @0x86f78');
  assert.equal(u32(0x86f70), mov(0, 0xf), 'mov r0,#0xf @0x86f70 (mission switch 15)');
  assert.equal(M.missionAward, 15);
  // Touch (checkTouchPoint @0x86604): ON -> only act 15000 closes (-16),
  // everything else merely re-arms the touch point; OFF -> whole-screen -5.
  assert.equal(u32(0x86648) & 0xff, 0x18, '15000 arm @0x86648');
  assert.equal(u32(0x866b0), 0xe3e0000f, 'mvn r0,#0xf @0x866b0');
  assert.equal(u32(0x866a4), 0xe3e00004, 'mvn r0,#4 @0x866a4 (OFF dismiss = -5)');
  assert.equal(miniMapTapOutcome(15000, {}).key, -16);
  assert.equal(miniMapTapOutcome(15007, {}).kind, 'touchpoint-init-only');
  assert.equal(miniMapTapOutcome(-1, { popup: true }).key, -5);
  // Leaf page (errata §8): T_D_IG page 0xc, in-game only (stuSetPage(0xc)
  // @0x86e60/0x86e6c; the only opener is GameFrame_KeyProc 0x39 @0x51144):
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.MiniMap.inGame.pages({}), [0xc]);
  assert.throws(() => ROP3_LEAF_PAGE_TABLE.MiniMap.outGame.pages({}), /GameFrame_KeyProc/);
  // Mission leaf: T_D_IG 0xa in-game / T_D_MM 0xf out-of-game (@0x87a28/0x87aa4
  // mov r0,#0xf/#0xa before b stuSetPage @0x90154); opening recounts the
  // 20-id bank into _iOpenMission (@0x87a54..0x87a8c).
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.MissionMenu.inGame.pages({}), [0xa]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.MissionMenu.outGame.pages({}), [0xf]);
  assert.equal(u32(0x87a28), mov(0, 0xf), 'mov r0,#0xf @0x87a28 (out-of-game page)');
  assert.equal(u32(0x87aa4), mov(0, 0xa), 'mov r0,#0xa @0x87aa4 (in-game page)');
  assert.equal(u32(0x87a88), 0xe3560014, 'cmp r6,#0x14 @0x87a8c-4 (20-id recount bound @0x87a88)');
});

/* ============ 9. classifications record ==================================== */

test('classification snapshot (IMMEDIATE / CONSTANT-RAM / DEVICE-DERIVED)', () => {
  const cls = FIX.classifications; // fixture-authored ledger
  assert.equal(cls.PC8, 'applied @0x8cc70 and @0x86fd0 (addls+4 = DEFAULT, verified in tests above)');
  assert.equal(cls.endingsCount, 'IMMEDIATE 0x1e @0x8c734; writer gate 0x1d @0x4f45c');
  assert.equal(cls.charIds, 'IMMEDIATE bound 10 @0x4ca14; table _enAbledCharIdx @0xb2d14 (12 B, u8)');
  assert.equal(cls.missionCount, 'IMMEDIATE 20 @0x87978; recount bound @0x87a88');
  assert.equal(cls.missionShift, 'NONE - render gate @0x8789c cmp #0x11 / @0x878a0 beq; chrome y-values context-identical (bar+label+count in-game vs subtitle+percent out-of-game)');
  assert.equal(cls.percents, 'positions DEVICE-DERIVED (live _lcdG +0x48/+0x4a); denominators IMMEDIATE 30/20/100; numerators CONSTANT-RAM _iEndingCnt 0xbf312 / _iOpenMission 0xbf29c / _iCharCnt 0xbf35e');
  assert.equal(cls.grids, 'origins/pitches DEVICE-DERIVED CX/CY +/- IMMEDIATE offsets; art children + colours IMMEDIATE; switch banks + paper gate CONSTANT-RAM');
});
});

// --- tests/rop3-dialogue-text-faithful.test.js ---
await __suiteDescribe("rop3-dialogue-text-faithful", async () => {
/** Pack 3 DIALOGUE / TEXT RENDERING / SKIP FAITHFULNESS vs NATIVE (guest3.arm32)
 *
 * Every native word below was READ from .analysis/rop3/native/guest3.arm32
 * (1,135,454 B, SHA-256 identical to .analysis/rop4/native/libroomofprey3.arm32;
 *  VA == file offset for the first LOAD segment).
 *
 * DEFECT pins are GREEN with "fix means" lines (documents the deviation so it
 * cannot be silently forgotten or re-discovered).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ================= 1. NATIVE TEXTBOX & DIALOGUE WORDS ================= */

test('p3 native wrap ladder: sub 0x14 / 0x28 / 0x3c / 0x32 + 116 battle constant', () => {
  // EventMgr_setTextBox @0x41c70 writes wrapped width to [r4, #0xb0]
  assert.equal(u32(0x41cf0), 0xe2422014, 'sub r2,r2,#0x14 @0x41cf0 (mode-0 standard = lcdW - 20 = 220)');
  assert.equal(u32(0x41d0c), 0xe2422028, 'sub r2,r2,#0x28 @0x41d0c (ops 48/54/59 = lcdW - 40 = 200)');
  assert.equal(u32(0x41d80), 0xe242203c, 'sub r2,r2,#0x3c @0x41d80 (modes 9/10 without faces = lcdW - 60 = 180)');
  assert.equal(u32(0x41d98), 0xe2422032, 'sub r2,r2,#0x32 @0x41d98 (mode-4 popup = lcdW - 50 = 190)');
  assert.equal(u32(0x41da8), 0xe3a03074, 'mov r3,#0x74 @0x41da8 (mode-9 battle face wrap = 116)');
  assert.equal(u32(0x41cbc), 0xe3520036, 'cmp r2,#0x36 @0x41cbc (op54 test)');
  assert.equal(u32(0x41cc0), 0x13520030, 'cmpne r2,#0x30 @0x41cc0 (op48 test)');
});

test('p3 native line pitch: HEIGHT_HAN is 11, advance is HEIGHT_HAN + 5 = 16', () => {
  // HF_Initialize @0x63a5c stores HEIGHT_HAN from argument (ip=11 @0x84ec8)
  assert.equal(u32(0x84ec8), 0xe3a0c00b, 'mov ip,#0xb @0x84ec8 (ip = 11)');
  assert.equal(u32(0x63ba4), 0xe5c38000, 'strb r8,[r3] @0x63ba4 (HEIGHT_HAN @0x000bce8c := 11)');
  // Both draw routines read HEIGHT_HAN and add 5:
  assert.equal(u32(0x6810c), 0xe2833005, 'add r3,r3,#5 @0x6810c (HF_DrawTextAnchorH2 row pitch = 11 + 5 = 16)');
  assert.equal(u32(0x68114), 0xe0822003, 'add r2,r2,r3 @0x68114 (y += 16)');
  assert.equal(u32(0x66524), 0xe2833005, 'add r3,r3,#5 @0x66524 (HF_DrawTextAnchorH2ForPanicR row pitch = 11 + 5 = 16)');
  assert.equal(u32(0x66528), 0xe0811003, 'add r1,r1,r3 @0x66528 (y += 16)');
});

test('p3 native frame & origin: mode 0 boxY is lcdH-75, text origin (10, lcdH-70)', () => {
  // EventMgr_drawText @0x48874 mode-0 box Y
  assert.equal(u32(0x488dc), 0xe246604b, 'sub r6,r6,#0x4b @0x488dc (boxY = lcdH - 75 = 325 @400)');
  // EventMgr_drawTextFrame @0x47444 text pen
  assert.equal(u32(0x47478), 0xe2878005, 'add r8,r7,#5 @0x47478 (textY = boxY + 5 = lcdH - 70 = 330 @400)');
  assert.equal(u32(0x474c0), 0x1289900a, 'addne sb,sb,#0xa @0x474c0 (textX = 10)');
  // Background fill:
  assert.equal(u32(0x47644), 0xe3a0c003, 'mov ip,#3 @0x47644 (alpha mode 3)');
  assert.equal(branchTarget(0x47658), 0x38fb0, 'bl DM_FillRectBlendingRGB @0x47658');
  assert.equal(u32(0x479ac), 0x004b4a4a, 'literal @0x479ac is colour 0x004b4a4a (#4b4a4a)');
});

test('p3 native next-page marker: children 17 & 18 at (lcdW-19, lcdH-25), 5-on/5-off blink', () => {
  // EventMgr_drawDnArrow @0x42204: frame % 10 <= 4
  assert.equal(u32(0x42220), 0xe0c13192, 'smull r3,r1,r2,r1 @0x42220 (magic 0x66666667 / 10)');
  assert.equal(u32(0x4223c), 0xe3520004, 'cmp r2,#4 @0x4223c (blink 5 on / 5 off)');
  assert.equal(u32(0x4224c), 0xe3a01011, 'mov r1,#0x11 @0x4224c (child 17)');
  assert.equal(u32(0x422e0), 0xe3a01012, 'mov r1,#0x12 @0x422e0 (child 18)');
  // EventMgr_drawTextFrame placement:
  assert.equal(u32(0x47600), 0xe2411019, 'sub r1,r1,#0x19 @0x47600 (y = lcdH - 25)');
  assert.equal(u32(0x47604), 0xe2400013, 'sub r0,r0,#0x13 @0x47604 (x = lcdW - 19)');
});

test('p3 native op49/50 face mapping: operand[0] % 12 is face index, operand[2] is textId', () => {
  // EventMgr_setTextScript @0x4a548 op49 arm @0x4a7fc
  assert.equal(u32(0x4a7fc), 0xe5d45010, 'ldrb r5,[r4,#0x10] @0x4a7fc (r5 = operand[2] textId)');
  assert.equal(branchTarget(0x4a800), 0x41590, 'bl EventMgr_getRealCharImgIdx @0x4a800 (arg r0 = operand[0])');
  assert.equal(u32(0x4a804), 0xe1d430df, 'ldrsb r3,[r4,#0xf] @0x4a804 (r3 = operand[1] motion)');
  assert.equal(u32(0x4a80c), 0xe1d420de, 'ldrsb r2,[r4,#0xe] @0x4a80c (r2 = operand[0] charId/nameId)');
  assert.equal(branchTarget(0x4a820), 0x43c04, 'b EventMgr_setTextBoxWithFace @0x4a820 (r0=textId, r1=faceId, r2=charId, r3=motion)');
  // EventMgr_getRealCharImgIdx @0x41590 computes modulo 12:
  assert.equal(u32(0x415d4), 0xe3a0200c, 'mov r2,#0xc @0x415d4 (modulo 12 multiplier)');
});

test('p3 native skip: SoftKey1 [0..51]x[lcdH-20..lcdH-2], movieSkip 103 opcodes, stopSkip @0x4187c', () => {
  // MainFrame_checkPointSoftKey1 @0x6de58:
  assert.equal(u32(0x6de84), 0xe3a0c033, 'mov ip,#0x33 @0x6de84 (width = 51)');
  assert.equal(u32(0x6de98), 0xe3a0c012, 'mov ip,#0x12 @0x6de98 (height = 18)');
  assert.equal(u32(0x6de9c), 0xe2433014, 'sub r3,r3,#0x14 @0x6de9c (y = lcdH - 20)');
  // MainFrame_checkEventSkipKey @0x6dec4 posts '#':
  assert.equal(u32(0x6defc), 0xe3a00023, "mov r0,#0x23 @0x6defc ('#' = 0x23)");
  // EventMgr_stopSkip @0x4187c clears _eventManager[0x17]:
  assert.equal(u32(0x41890), 0xe5c23017, 'strb r3,[r2,#0x17] @0x41890 (clear skip flag)');
  // EventMgr_movieSkip @0x49964 jump table:
  assert.equal(u32(0x4997c), 0xe3530066, 'cmp r3,#0x66 @0x4997c (103 opcodes 0..102)');
});

test('p3 native tap during fade: tickEvent==0 exits Render epilogue @0x4c248', () => {
  assert.equal(branchTarget(0x4c024), 0x4bed4, 'bl EventMgr_tickEvent @0x4c024');
  assert.equal(u32(0x4c028), 0xe3500000, 'cmp r0,#0 @0x4c028');
  assert.equal(branchTarget(0x4c02c), 0x4c248, 'beq 0x4c248 @0x4c02c (exits without touch check when busy/fade)');
});

/* ================= 2. FIXED PINS (were DEFECT; now green on the fix) =========
 * Each carries a "move-back-means" line so the deviation can never silently
 * return. */

test('FIXED (was DEFECT): line pitch 16, not the RoP1 15', () => {
  assert.equal(P3_LH, 16, 'text.js LINE_HEIGHT is the native HEIGHT_HAN+5 = 16');
  assert.equal(ROP3_NATIVE_METRICS.lineAdvance, 16, 'font.js lineAdvance is 16 (@0x6810c / @0x66524)');
  assert.equal(P3_LH, ROP3_NATIVE_METRICS.lineAdvance, 'text.js reads the metric, never a literal');
  assert.equal(rop3DialogueLinesPerPage(60), 21, 'op60 divisor follows: (400-19)/((16-5)+7) = 381/18 = 21');
  assert.notEqual(P3_LH, 15, 'move-back-means: pinning 15 re-feeds the RoP1 advance; every line 1 px cramped');
});

test('FIXED (was DEFECT): text origin (10, lcdH-70); boot.js off STANDARD_TEXT', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  assert.ok(!bootSrc.includes('STANDARD_TEXT'), 'boot.js no longer imports/passes the RoP1 STANDARD_TEXT');
  assert.ok(bootSrc.includes('ROP3_TEXTBOX_SHEET') || bootSrc.includes('rop3TextBoxDrawPlan'), 'boot.js paints through the RoP3 frame recipe');
  assert.equal(ROP3_TEXTBOX_SHEET.textOrigin(400).x, 10, 'textX = 0xa @0x474c0');
  assert.equal(ROP3_TEXTBOX_SHEET.textOrigin(400).y, 330, 'textY = lcdH-70 @400 (@0x488dc + @0x47478)');
  assert.equal(ROP3_TEXTBOX_SHEET.textOrigin(480).y, 410, 'derived from the live height (480-70), never baked');
  assert.equal(ROP3_TEXTBOX_SHEET.boxY(400), 325, 'boxY = lcdH-75 @0x488dc');
  assert.equal(ROP3_TEXTBOX_SHEET.boxY(480), 405, 'boxY derived too');
  assert.equal(STANDARD_TEXT.x, 11, 'scene.js STANDARD_* stays the RoP1 card (pack 1/2 untouched)');
  assert.notEqual(ROP3_TEXTBOX_SHEET.textOrigin(400).y, 337, 'move-back-means: 337 is the RoP1 origin');
});

test('FIXED (was DEFECT): backdrop #4b4a4a blend level 3 painted (50/50), both sizes', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  assert.ok((bootSrc.includes('ROP3_TEXTBOX_SHEET') || bootSrc.includes('rop3TextBoxDrawPlan')) && (bootSrc.includes('dmFillRectBlendingRGB3') || bootSrc.includes('fillRect')), 'boot.js paints the backdrop rect');
  assert.equal(ROP3_TEXTBOX_SHEET.rgb, '#4b4a4a');
  assert.equal(ROP3_TEXTBOX_SHEET.rgbWord, 0x004b4a4a, 'literal @0x479ac');
  assert.equal(ROP3_TEXTBOX_SHEET.blendLevel, 3, 'mov ip,#3 @0x47644');
  assert.equal(ROP3_TEXTBOX_SHEET.blendPct, 50, 'level-3 LUT canvas approximation = full 50/50 (never 3/15 or 3/255)');
  assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.backdrop(240, 400) }, { x: 0, y: 325, w: 240, h: 75 });
  assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.backdrop(320, 480) }, { x: 0, y: 405, w: 320, h: 75 }, 'both sizes, device-derived');
  assert.notEqual(ROP3_TEXTBOX_SHEET.blendPct, 20, 'move-back-means: 3/15 = 20% was a guess; the runtime LUT is full coverage');
});

test('FIXED (was DEFECT): op49/50 face = operand[0] % 12, textId = operand[2]', () => {
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'application', 'vm.js'), 'utf8');
  assert.ok(vmSrc.includes('rop3RealCharImgIdx(u8(operands[0]))'), 'face index decodes operand[0] through getRealCharImgIdx');
  assert.ok(!vmSrc.includes('face: u8(operands[2])'), 'the old textId-as-face misread is gone');
  assert.equal(u32(0x4a7fc), 0xe5d45010, 'ldrb r5,[r4,#0x10] @0x4a7fc (operand[2] = textId)');
  assert.equal(branchTarget(0x4a800), 0x41590, 'bl EventMgr_getRealCharImgIdx @0x4a800 (operand[0] -> face)');
  assert.equal(u32(0x415d4), 0xe3a0200c, 'mov r2,#0xc @0x415d4 (modulo 12)');
  assert.equal(rop3RealCharImgIdx(14), 2, 'real char image idx = 14 % 12');
  assert.equal(rop3RealCharImgIdx(0), 0, 'charId 0 -> face 0');
  // [rop3-parity-faces] @0x41590 folds u8 ids first (>200 +0x38, >100 -100, >50 -50):
  // 0xff -> 55 -> 7 (the Unicorn sweep of all 256 ids is tests/rop3-parity-faces.test.js).
  assert.equal(rop3RealCharImgIdx(-1), 7, 'u8 0xff -> (0xff+0x38)&0xff = 55 -> 55 % 12');
  assert.equal(rop3RealCharImgIdx(101), 1, '101 -> 1 (not 101 % 12)');
});

test('FIXED (was DEFECT): next-page marker children 17/18 blink in boot.js', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  assert.ok(bootSrc.includes('drawDnArrow'), 'marker draw present');
  assert.ok(bootSrc.includes('ROP3_TEXTBOX_MARKER'), 'marker recipe wired to boot paint');
  assert.equal(ROP3_TEXTBOX_MARKER.record, 'i/MGR_GUI', 'served record (manifest rec 82), children 17/18');
  assert.deepEqual(ROP3_TEXTBOX_MARKER.cells.map((c) => c.child), [17, 18], 'child 17 (0x11) first (x+3), then 18');
  assert.equal(ROP3_TEXTBOX_MARKER.x(240), 221, 'x = lcdW-19 @0x47604');
  assert.equal(ROP3_TEXTBOX_MARKER.y(400), 375, 'y = lcdH-25 @0x47600');
  assert.equal(ROP3_TEXTBOX_MARKER.x(320), 301, 'derived both widths');
  assert.equal(ROP3_TEXTBOX_MARKER.y(480), 455, 'derived both heights');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(0), true, 'frame 0..4 on');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(4), true, 'frame 4 on');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(5), false, 'frame 5..9 off (cmp #4 @0x4223c)');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(9), false, 'frame 9 off');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(10), true, 'period 10');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(null), false, 'missing mainFrame twin fails closed');
  assert.equal(Boolean(bootSrc.includes('ROP3_TEXTBOX_MARKER.visible(blinkFrame)')), true, 'boot gates the blink on the live counter');
  assert.equal(Boolean(bootSrc.includes('const blinkFrame = live !== null ? evtClock.n : frameNo;')), true,
    'a LIVE box reads the reset-aware MainFrame counter (evtClock) — the host paint counter did not reset on initTextBox (S09-13); frameNo stays the observation override');
});

test('FIXED (was DEFECT): ROP3_SKIP_ZONE derived from lcdH (host state lane)', () => {
  const stateSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'state.js'), 'utf8');
  const hudSrc = fs.readFileSync(path.join(ROOT, 'src', 'platform', 'classic', 'hud-descriptors.js'), 'utf8');
  assert.ok(hudSrc.includes('export function rop3SkipZone('), 'zone is a function of the live LCD, not a frozen constant');
  assert.ok(!/ROP3_SKIP_ZONE = Object\.freeze\(\{\s*x0: 0,\s*x1: 51,\s*y0: 380/.test(stateSrc + hudSrc), 'the baked 380..398 constant is gone');
  assert.ok(hudSrc.includes('y0: lcdH - 20, y1: lcdH - 2'), 'native derivation y0=lcdH-20, y1=lcdH-2 (@0x6de9c)');
  assert.ok(stateSrc.includes('isRoP3SkipPoint(x, y, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT)'), 'hit test takes the live lcdW/lcdH');
  assert.deepEqual({ ...rop3SkipZone(240, 400) }, { x0: 0, x1: 51, y0: 380, y1: 398 }, 'the shipped 240x400 zone');
  assert.deepEqual({ ...rop3SkipZone(320, 480) }, { x0: 0, x1: 51, y0: 460, y1: 478 }, 'derived on a taller LCD');
  assert.equal(isRoP3SkipPoint(10, 390), true);
  assert.equal(isRoP3SkipPoint(10, 370), false);
  assert.notEqual(400 - 20, 380 + 80, 'move-back-means: baking 380..398 is correct on exactly one 400-tall LCD');
});

test('FIXED (was DEFECT): tap during a fade is consumed (host input-router consume-fade)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'input-router.js'), 'utf8');
  assert.ok(appSrc.includes("return 'consume-fade';"), 'screenFx/delay/yield taps consume with no state change');
  assert.match(appSrc, /if \(snap\.wait === 'screenFx' \|\| snap\.wait === 'delay' \|\| snap\.wait === 'yield'\) \{/,
    'the fade owner arm dispatches the verdict');
  assert.equal(branchTarget(0x4c02c), 0x4c248, 'beq @0x4c02c exits EventMgr_Render while tickEvent == 0 (fade)');
});

/* ================= 3. REAL STRING PAGE SPLITS FIXTURE (240 vs 320) ================= */

test('real string splits fixture: verifies page counts and splits for 3 long strings at 240 and 320', () => {
  const fixturePath = path.join(ROOT, 'tests', 'fixtures', 'rop3-dialogue-text-faithful', 'page-splits.json');
  assert.ok(fs.existsSync(fixturePath), 'page-splits.json fixture exists');
  const fix = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

  const { s1, s2, s3 } = fix.strings;
  assert.equal(s1.length, 386);
  assert.equal(s2.length, 399);
  assert.equal(s3.length, 584);

  // [rop3-parity-dialogue] counts re-derived with the native PROPORTIONAL ASCII
  // advance (HF_getRealEngWidth @0x62d40: ' ' 4, '.' 3 ...); the former
  // numbers came from a fixed advance 7 and were not native.
  // mode 0: 240 (w=220) vs 320 (w=300)
  const m0_240 = fix.splits.mode0_240.results;
  const m0_320 = fix.splits.mode0_320.results;
  assert.equal(m0_240.s1.pageCount, 8);
  assert.equal(m0_320.s1.pageCount, 8);
  // s2 wraps into fewer lines and fewer pages on wider display:
  assert.equal(m0_240.s2.pageCount, 9);
  assert.equal(m0_240.s2.lineCount, 25);
  assert.equal(m0_320.s2.pageCount, 8); // 1 page fewer!
  assert.equal(m0_320.s2.lineCount, 22);
  // s3 wraps into fewer lines and fewer pages on wider display:
  assert.equal(m0_240.s3.pageCount, 12);
  assert.equal(m0_240.s3.lineCount, 34);
  assert.equal(m0_320.s3.pageCount, 10);
  assert.equal(m0_320.s3.lineCount, 30);

  // mode 4 (popup): 240 (w=190) vs 320 (w=270)
  const m4_240 = fix.splits.mode4_240.results;
  const m4_320 = fix.splits.mode4_320.results;
  assert.equal(m4_240.s1.pageCount, 8);
  assert.equal(m4_320.s1.pageCount, 8);
  assert.equal(m4_240.s2.pageCount, 9);
  assert.equal(m4_320.s2.pageCount, 8);
  assert.equal(m4_240.s3.pageCount, 12);
  assert.equal(m4_320.s3.pageCount, 11);
});
});

// --- tests/rop3-minigames.test.js ---
await __suiteDescribe("rop3-minigames", async () => {
  const frame = __imp_0_frame;
/** GAME-PACK 3 (RoP3) MINIGAME tests — the id→implementation table pinned
 *  from the binary's own dispatch tables (contract.js header: five `addls
 *  pc,pc,rN,lsl #2` switches re-read entry-by-entry — defaults at A+4, cases
 *  from A+8, the jump-table trap), per-game deterministic play-to-success and
 *  play-to-failure sequences asserting the EXACT switch byte latched through
 *  the REAL VM (op23 two-stage suspend + resolveMinigame + origin re-entry),
 *  the timing model pinned per game (frame-counted gauge/playback vs the
 *  wall-clock countdown), the NEW battle pair's full lifecycle, and alpha
 *  routed through src/render/rop3/alpha-domains.js with the legacy
 *  bare-`alpha` / byte-in-percent shapes proven to THROW.
 *
 *  Fail-closed: unknown minigame ids throw at BOTH seams — createMiniGame()
 *  (this pack) and vm.resolveMinigame() (registry maxId).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


/* ---------- helpers ---------- */

function syntheticSession({ conds, funcs, header }) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    ...(header ? { header } : {}),
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

/** op23 '17 id back' dispatched from event chunk 1 → stage 1 yields; the
 *  NEXT tickEvent frame launches. The entry chunk 0 (function 0, empty) stays
 *  separate so a minigame exit that re-enters the origin does not re-launch. */
function launchViaVm(id, back = 0xff, { runningClock = false } = {}) {
  const g = syntheticSession({ conds: ['00', '01'], funcs: ['', `17${id.toString(16).padStart(2, '0')}${back.toString(16).padStart(2, '0')}`] });
  if (runningClock) g.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  g.enterMap(0);
  assert.equal(g.wait, null, 'the entry chunk leaves the room idle');
  g.dispatchEvent(ROP3_TRIGGER_OKKEY, 1);
  assert.equal(g.wait, 'yield', 'op23 stage 1 (Token_get(2)) yields the frame');
  g.tick();
  assert.equal(g.wait, 'minigame', 'tickEvent case 0x17 ran MiniGame_LoadMiniGame');
  assert.equal(g.pendingRequest.type, 'minigame');
  assert.equal(g.pendingRequest.slot, id);
  assert.equal(g.pendingRequest.loadWhat, 6);
  return g;
}

/** Drive a game launch→done; throws if the scripted inputs don't reach exit. */
function playToOutcome(id, ctx, inputs, back = 0xff) {
  const vm = launchViaVm(id, back);
  let state = createMiniGame(id, { nowMs: 0, ...ctx });
  for (const inp of inputs) {
    const r = stepMiniGame(state, inp);
    state = r.state;
    if (r.done) return { vm, state, done: true };
  }
  throw new Error(`slot ${id}: scripted inputs never reached the exit (popup=${state.popup}, done=${state.done})`);
}

/** The exact switch byte written by the exit — via the REAL VM's
 *  resolveMinigame — plus the parked/resumed interpreter proof. */
function roundTrip(id, ctx, inputs, { outcome, bit }, back = 0xff) {
  const { vm, state, done } = playToOutcome(id, ctx, inputs, back);
  assert.equal(done, true, `slot ${id}: script must reach the exit`);
  assert.equal(state.success, outcome === 'success', `slot ${id} ${outcome}: layer verdict`);
  assert.equal(vm.wait, 'minigame', 'the interpreter stayed PARKED while the game owned the frame');
  vm.resolveMinigame({ id, outcome });
  const ev = vm.effects.filter((e) => e.type === 'minigameResult').pop();
  assert.equal(ev.minigameId, id);
  assert.equal(ev.flagSet, bit, `slot ${id} ${outcome}: exact switch byte`);
  if (bit !== null) {
    assert.equal(getSwitchEventRop3(vm.game, bit), 1, `switch event ${bit} latched`);
    const other = (outcome === 'success' ? FAIL_SWITCH : SUC_SWITCH)[id];
    if (other !== 0xff) assert.equal(getSwitchEventRop3(vm.game, other), 0, 'the OTHER verdict bit stays clear');
  }
  assert.equal(vm.mapId, 0, 'origin room re-entered (ExitMiniGame _mapToLoad = _curMapNum + setLoadWhat(4))');
  assert.equal(vm.game.miniIdx, id, '_iCurMiniIdx retained (ExitMiniGame @0x7d538 / Finalize @0x7d444 never store it)');
  assert.equal(vm.wait, 'loader', 'ExitMiniGame only REQUESTS loader4 @0x7d5a0 (tail MiniGame_Finalize @0x7d444)');
  vm.tick(50); // LoadFrame_Process + Finalize re-enters the origin, then its Render
  assert.equal(vm.mapId, 0, 'the loader frame re-entered the origin room');
  assert.equal(vm.wait, null, 'the origin entry ran on the loader frame; the room is idle again');
  return vm;
}

const tick = (frames = 1, nowMs = 0) => ({ type: 'tick', frames, nowMs });
const gateOK = KEY.OK; // dismiss a result card = ExitMiniGame(1|0)

/* ---------- the pinned table ---------- */

test('rop3 minigame table: 16 slots pinned from the binary dispatch tables, byte-identical to the registry freeze', () => {
  assert.equal(SLOT_TABLE.length, 16);
  // SUC/FAIL bytes as re-read from @0xa8114 / @0xa8124 (contract.js header).
  assert.deepEqual([...SUC_SWITCH], [51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
  assert.deepEqual([...FAIL_SWITCH], [0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);
  // the registry's frozen copy (what resolveMinigame reads) must agree:
  assert.deepEqual([...ROP3_PACK.minigames.successSwitches], [...SUC_SWITCH]);
  assert.deepEqual([...ROP3_PACK.minigames.failureSwitches], [...FAIL_SWITCH]);
  assert.equal(ROP3_PACK.minigames.maxId, 15);
  assert.equal(ROP3_MINIGAME_TABLE.maxId, 15);
  assert.deepEqual([...ROP3_MINIGAME_TABLE.noTimerPause], [1, 12]);
  // families per slot — agreement of the five re-read tables:
  assert.deepEqual(SLOT_TABLE.map((r) => r.family), [
    'Ana', 'Peek', 'Light', 'Light', 'Digi', 'Digi', 'Press', 'Press', 'Release', 'Release',
    'Grasp', 'Puzzle', 'Peek', 'Ana', 'Ana', 'Ana',
  ]);
  assert.deepEqual(SLOT_TABLE.map((r) => r.successBit), SUC_SWITCH.map((b) => (b === 0xff ? null : b)));
  assert.deepEqual(SLOT_TABLE.map((r) => r.failBit), FAIL_SWITCH.map((b) => (b === 0xff ? null : b)));
  // anchors settle the numbering: the two no-timer-pause ids are exactly the
  // two bare-return CheckSucFail entries, both switch-less peeks.
  for (const s of [1, 12]) {
    assert.equal(SLOT_TABLE[s].noTimerPause, true);
    assert.equal(SLOT_TABLE[s].check, '0x7b38c(return1)');
  }
  // case-0 of the KeyProc table is Ana's handler @0x7da6c, NOT the default
  // arm at addls+4 (@0x7d7d8 → 0x7d8b4 consume) — the trap, avoided:
  assert.equal(describeSlot(0).keys, '0x7da6c');
  // dial cell mapping: (d+9)%10 — the 0x7b3bc smull magic:
  assert.deepEqual([1, 2, 4, 5].map(dialCell), [0, 1, 3, 4]);
});

test('fail-closed: unknown minigame id THROWS at both seams (never silently succeeds)', () => {
  for (const bad of [16, 61, -1, 3.5, '4', null]) {
    assert.throws(() => describeSlot(bad), RangeError, `describeSlot(${String(bad)})`);
    assert.throws(() => createMiniGame(bad, { rng: (lo) => lo, answer: [1, 1, 1, 1] }), RangeError, `createMiniGame(${String(bad)})`);
  }
  // the id-61 site (scene 3, the known broken request) still latches nothing:
  const vm61 = syntheticSession({ conds: ['00'], funcs: ['173dff'] }); // op23 id 61 (0x3d), back −1
  vm61.enterMap(0);
  vm61.tick();
  assert.equal(vm61.wait, 'minigame', 'the VM latches the request like native (tables take their default arms)');
  assert.throws(() => vm61.resolveMinigame({ id: 61, outcome: 'success' }), RangeError,
    'resolveMinigame refuses slot 61 (registry maxId 15) — an unknown id can never auto-succeed');
  assert.equal(getSwitchEventRop3(vm61.game, 51), 0);
});

/* ---------- Ana (slots 0/13/14/15) ---------- */

/** Cursor walk on the dial (0x7da6c chain — cursor id is linear over the
 *  2-column × 5-row column-major grid the render maps as X[i/5], Y[i%5]):
 *  DOWN/UP change the column, RIGHT drops row1→row2 (+5, same column), LEFT
 *  climbs (−5); DOWN at column 4 ARMS submit (0x7dc0c); then OK judges. */
function dialKeys(cells) {
  const keys = [];
  let cur = 0;
  const move = (to) => {
    while (cur !== to) {
      const row = cur >= 5 ? 1 : 0;
      const trow = to >= 5 ? 1 : 0;
      if (row === 0 && trow === 1) { keys.push(KEY.RIGHT); cur += 5; }
      else if (row === 1 && trow === 0) { keys.push(KEY.LEFT); cur -= 5; }
      else if (cur < to) { keys.push(KEY.DOWN); cur += 1; }
      else { keys.push(KEY.UP); cur -= 1; }
    }
  };
  for (const cell of cells) { move(cell); keys.push(KEY.OK); }
  const base = cur >= 5 ? 5 : 0;
  move(base + 4);
  keys.push(KEY.DOWN, KEY.OK);          // arm (DOWN at col4) then submit
  return keys;
}

test('ana slot 0 (random dial): code submit wins bit 51 through the REAL VM; wrong submit FAIL[0]=ff latches NOTHING', () => {
  const code = [1, 2, 4, 5];
  roundTrip(0, { answer: code }, [gateOK, ...dialKeys(code.map(dialCell)), gateOK], { outcome: 'success', bit: 51 });
  roundTrip(0, { answer: code }, [gateOK, ...dialKeys([0, 2, 4, 6]), gateOK], { outcome: 'failure', bit: null });
});

test('ana slot 13 (static {2,4,6,9} → cells {1,3,5,8}): win latches 69, wrong submit latches FAIL 70', () => {
  assert.deepEqual(SLOT_TABLE[13].params.code, [2, 4, 6, 9]);
  assert.deepEqual(SLOT_TABLE[13].params.code.map(dialCell), [1, 3, 5, 8]);
  roundTrip(13, {}, [gateOK, ...dialKeys([1, 3, 5, 8]), gateOK], { outcome: 'success', bit: 69 });
  roundTrip(13, {}, [gateOK, ...dialKeys([0, 2, 4, 6]), gateOK], { outcome: 'failure', bit: 70 });
});

test('ana slots 14/15: static rows of _iAnalogKey_0 @0xa8138; bits 71/72 and 73/74', () => {
  assert.deepEqual(SLOT_TABLE[14].params.code, [7, 6, 2, 5]);
  assert.deepEqual(SLOT_TABLE[15].params.code, [2, 5, 4, 7]);
  roundTrip(14, {}, [gateOK, ...dialKeys(SLOT_TABLE[14].params.code.map(dialCell)), gateOK], { outcome: 'success', bit: 71 });
  roundTrip(15, {}, [gateOK, ...dialKeys(SLOT_TABLE[15].params.code.map(dialCell)), gateOK], { outcome: 'success', bit: 73 });
  roundTrip(15, {}, [gateOK, ...dialKeys([0, 1, 2, 3]), gateOK], { outcome: 'failure', bit: 74 });
});

test('ana input model: UP disarms first (0x7da8c), count caps at 4 — at count 4 only an already-set cell reacts (0x7dd3c); slot 0 REFUSES to launch without the persisted answer', () => {
  assert.throws(() => createMiniGame(0, {}), /requires ctx.answer/);
  let g = createMiniGame(13, {});
  g = stepMiniGame(g, KEY.OK).state;                             // close the intro card first
  for (let i = 0; i < 4; i += 1) { g = stepMiniGame(g, KEY.OK).state; g = stepMiniGame(g, KEY.DOWN).state; } // cells 0..3 lit, cursor 4
  assert.equal(g.count, 4);
  g = stepMiniGame(g, KEY.DOWN).state;               // cursor 4 → armed (0x7dc0c)
  assert.equal(g.armed, 1);
  g = stepMiniGame(g, KEY.UP).state;                 // armed → UP only DISARMS (0x7da94), never moves
  assert.equal(g.armed, 0);
  assert.equal(g.cursor, 4, 'the UP disarm branch returns before the column walk');
  g = stepMiniGame(g, KEY.UP).state;                 // disarmed: cursor%5!=0 → 4→3
  assert.equal(g.cursor, 3);
  g = stepMiniGame(g, KEY.OK).state;                 // count==4, cursor 3 IS set → un-toggle (0x7dd48→0x7dcec)
  assert.equal(g.count, 3);
  g = stepMiniGame(g, KEY.DOWN).state;               // back to 4 (unset), count<4 → plain toggle
  g = stepMiniGame(g, KEY.OK).state;
  assert.equal(g.count, 4);
});

/* ---------- Light (slots 2/3) ---------- */

function lightPresses(combos) {
  const keys = [];
  let cur = 0;
  for (const c of combos) {
    // RIGHT is the forward shift: table @0x7ca2c → `b 0x7cb1c` → shiftCurSel3
    // @0x772fc `cmn r2,#4; beq 0x77324` (add). move-back-means: this helper
    // once shifted with KEY.DOWN, pinning the table misread — native entry
    // @0x7ca34 (idx3, DOWN −2) is `b 0x7cb18` = `pop {r4, pc}`: consumed, the
    // combo never moves.
    while (cur !== c) { keys.push(KEY.RIGHT); cur = (cur + 1) % 6; } // combo shift (0x7cb1c)
    keys.push(KEY.OK);                                              // pressSelect (0x7cb30)
  }
  return keys;
}

test('light: UNIT_GROUP/PUZ_UNIT read from the binary make combos {0,2,3} solve variant 0 → bit 52; slot 3 row set {2,3} → bit 53', () => {
  assert.deepEqual([...UNIT_GROUP[0]], [0, 1, 15, 3, 4, 5]);
  const xor = (units) => units.reduce((acc, u) => acc.map((v, i) => v ^ PUZ_UNIT[u][i]), new Array(16).fill(0));
  assert.equal(xor([UNIT_GROUP[0][0], UNIT_GROUP[0][2], UNIT_GROUP[0][3]]).every((b) => b !== 0), true);
  assert.equal(xor([UNIT_GROUP[2][0], UNIT_GROUP[2][3], UNIT_GROUP[2][4], UNIT_GROUP[2][5]]).every((b) => b !== 0), true);
  // rng draws the variant: slot 2 rng(0,1)→0 (row 0), slot 3 rng(2,3)→2 (row 2):
  roundTrip(2, { rng: (lo) => lo }, [gateOK, ...lightPresses([0, 2, 3]), gateOK], { outcome: 'success', bit: 52 });
  roundTrip(3, { rng: (lo) => lo }, [gateOK, ...lightPresses([0, 3, 4, 5]), gateOK], { outcome: 'success', bit: 53 });
});

test('light slot 2: five misses exhaust the attempts → SetPop(2) → FAIL[2]=0xff → NO bit (retry is by re-approach)', () => {
  const { vm, state } = playToOutcome(2, { rng: (lo) => lo }, [gateOK, ...lightPresses([0, 1, 2, 3, 4]), gateOK]);
  assert.equal(state.success, false);
  vm.resolveMinigame({ id: 2, outcome: 'failure' });
  assert.equal(vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
  for (const b of [51, 52, 53]) assert.equal(getSwitchEventRop3(vm.game, b), 0);
});

/* ---------- Digi (slots 4/5) — the frame-counted echo ---------- */

const digiKeyFor = (v) => (v <= 8 ? 0x31 + v : v === 9 ? 0x2a : v === 10 ? 0x30 : 0x23);

function scriptedRng(seed = 0) {
  let n = seed;
  return (lo, hi) => lo + (n++ % (hi - lo + 1)); // successive values — no adjacent repeats
}

function digiRun(state, { wrongFirst = false } = {}) {
  let f = 0;
  let out = state;
  const echoes = [];
  for (let round = 0; round < 3; round += 1) {
    while (out.phase !== 3) out = stepMiniGame(out, tick(1, (f += 1))).state;
    echoes.push(out.cmd.slice(0, out.len));
    for (let i = 0; i < out.len; i += 1) {
      const v = wrongFirst && i === 0 ? (out.cmd[0] + 1) % 12 : out.cmd[i];
      out = stepMiniGame(out, digiKeyFor(v)).state;
    }
    out = stepMiniGame(out, tick(1, (f += 1))).state; // the renderer tail judges
    if (out.popup !== POPUP.PLAY) break;
  }
  return { out, echoes, frames: f };
}

// gState+3..9 is the 7-byte command buffer (Digi_CreateNumber @0x7a488 fills
// it with −1 first); the echo is its first `len` bytes. The input window opens
// after 4 idle + 4 prompt + 5·len playback frames (Digi_Render tail
// @0x7c520/@0x7c4d4, Unicorn-proven in rop3-parity-minigames) — move-back-
// means: this test once pinned 8+5·(len+1), five frames late (P3-DIGI-PHASE).
test('digi slot 4: intro close arms round 0 (PopKeyProc 0x7d634); three clean echoes (len 3→4→5) win bit 54; the input window opens ONLY at frame 8+5·len and digits before it are rejected', () => {
  const vm = launchViaVm(4);
  let state = createMiniGame(4, { rng: scriptedRng(0), nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;
  assert.equal(state.popup, POPUP.PLAY);
  assert.equal(state.round, 0);
  assert.deepEqual(state.cmd.slice(0, state.len), [0, 1, 2], 'CreateRanNum(0,11) rolls 3 digits for round 0');
  assert.deepEqual(state.cmd.slice(state.len), [-1, -1, -1, -1], 'the rest of the 7-byte buffer stays −1 (0x7a4b8)');
  assert.equal(stepMiniGame(state, 0x31).state.pos, 0, 'phase 0 rejects pad digits (0x7d82c cmp #3)');
  const echoes = [];
  let f = 0;
  for (let round = 0; round < 3; round += 1) {
    let opened = 0;
    while (state.phase !== 3) { state = stepMiniGame(state, tick(1, (f += 1))).state; opened += 1; }
    // rounds 1/2: the judging frame's StartNew @0x7b4f8 runs inside Digi_Render,
    // whose tail @0x7c520 already counts that frame as idle tick 1.
    assert.equal(opened, (round === 0 ? 8 : 7) + 5 * state.len, `round ${round}: input opens at exactly ${round === 0 ? 8 : 7}+5·len frames — never wall-clock`);
    echoes.push(state.cmd.slice(0, state.len));
    for (const d of state.cmd.slice(0, state.len)) state = stepMiniGame(state, digiKeyFor(d)).state;
    state = stepMiniGame(state, tick(1, (f += 1))).state; // the renderer tail judges (0x7c7dc)
  }
  assert.deepEqual(echoes, [[0, 1, 2], [3, 4, 5, 6], [7, 8, 9, 10, 11]], 'rounds echo len 3,4,5');
  assert.equal(state.popup, POPUP.SUCCESS, 'round 2 (round>1) match → SetPop(1) (0x7b4f0 bgt)');
  state = stepMiniGame(state, gateOK).state;
  assert.equal(state.done, true);
  vm.resolveMinigame({ id: 4, outcome: 'success' });
  assert.equal(getSwitchEventRop3(vm.game, 54), 1);
  assert.equal(getSwitchEventRop3(vm.game, 55), 0);
});

test('digi slot 4: one wrong echo → SetPop(2) → FAIL 55, never auto-succeeds (and CLR is NOT an exit here — refuted by the @0x7d81c chain)', () => {
  const vm = launchViaVm(4);
  let state = createMiniGame(4, { rng: scriptedRng(0), nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;
  const { out } = digiRun(state, { wrongFirst: true });
  assert.equal(out.popup, POPUP.FAILURE);
  const stillIn = stepMiniGame(out, KEY.CLR).state; // result gate DOES accept CLR (0x7d65c path) → exits
  assert.equal(stillIn.done, true);
  assert.equal(stillIn.success, false);
  vm.resolveMinigame({ id: 4, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(vm.game, 55), 1);
  assert.equal(getSwitchEventRop3(vm.game, 54), 0);
});

test('digi slot 5 (dead slot): len base 5 → echoes 5,6,7; bits 56/57; never launched per the op23 histogram', () => {
  assert.equal(SLOT_TABLE[5].params.neverLaunched, true);
  let st = createMiniGame(5, { rng: scriptedRng(0), nowMs: 0 });
  st = stepMiniGame(st, gateOK).state;
  assert.equal(st.len, 5);
  assert.deepEqual(st.cmd.slice(0, st.len), [0, 1, 2, 3, 4]);
  const { out } = digiRun(st, { wrongFirst: true });
  assert.equal(out.popup, POPUP.FAILURE);
  const vm = launchViaVm(5);
  vm.resolveMinigame({ id: 5, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(vm.game, 57), 1);
});

/* ---------- Press / Release — the two clocks must not trade places ---------- */

test('press slot 6: +6 per press, clamp→100 wins bit 58; decay is −3 per 9 render FRAMES (not ms), expiry is WALL CLOCK', () => {
  roundTrip(6, {}, [gateOK, ...Array.from({ length: 17 }, () => KEY.OK), gateOK], { outcome: 'success', bit: 58 });

  const vm = launchViaVm(6, 0xff, { runningClock: true });
  assert.equal(vm.game.timer2.paused, true, 'id 6 pauses the room clock (LoadMiniGame @0x7d068)');
  let state = createMiniGame(6, { nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;                    // intro close starts the countdown (0x7d6b0)
  assert.equal(state.timer.paused, false);
  for (let i = 0; i < 16; i += 1) state = stepMiniGame(state, KEY.OK).state;
  assert.equal(state.gauge, 96, '16 presses × +6 ([st+3]=6 @0x7e568)');
  for (let i = 0; i < 8; i += 1) state = stepMiniGame(state, tick(1, 0)).state; // 8 FRAMES, zero wall clock
  assert.equal(state.gauge, 96, '[st+1] counts 8→0; decay fires on the WRAP frame');
  state = stepMiniGame(state, tick(1, 0)).state;                // 9th frame
  assert.equal(state.gauge, 93, 'wrap: reload 8 + gagePlus(−3) (0x7bc68..0x7bc74) — frame-counted');
  state = stepMiniGame(state, { type: 'tick', frames: 1, nowMs: 10001 }).state; // expiry on frame 10
  assert.equal(state.popup, POPUP.FAILURE, 'Press_drawTimer @0x7bc9c tail → CheckSucFail → SetPop(2) at 10000 ms');
  state = stepMiniGame(state, gateOK).state;
  assert.equal(state.done, true);
  vm.resolveMinigame({ id: 6, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(vm.game, 59), 1);
  assert.equal(getSwitchEventRop3(vm.game, 58), 0);
});

test('press slot 7: +4 per press — 25 mashes land EXACTLY 100 with NO verdict, the 26th pops success → bit 60 (FAIL 61)', () => {
  // gagePlus @0x7b684 stores the s8 sum FIRST, then @0x7b6bc `cmp r1,#0x64`
  // / @0x7b6c0 `bxle lr` — a sum of exactly 100 RETURNS without judging; the
  // CheckSucFail tail `b 0x7b2f4` @0x7b6cc only runs when the sum EXCEEDS
  // 100. move-back-means: this script once won on 25 presses, pinning the
  // old ==100-pops verdict.
  let state = createMiniGame(7, { nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;                              // intro close
  for (let i = 0; i < 25; i += 1) state = stepMiniGame(state, KEY.OK).state;
  assert.equal(state.gauge, 100, '25×4 = exactly 100');
  assert.equal(state.popup, POPUP.PLAY, 'no verdict at exactly 100 (bxle lr @0x7b6c0)');
  state = stepMiniGame(state, KEY.OK).state;                              // 100+4 = 104 → clamp + judge
  assert.equal(state.gauge, 100, 'stored clamped to 100 (@0x7b6c4/0x7b6c8)');
  assert.equal(state.popup, POPUP.SUCCESS, 'the 26th press pops the success card (CheckSucFail @0x7b440 beq → SetPop(1))');
  roundTrip(7, {}, [gateOK, ...Array.from({ length: 26 }, () => KEY.OK), gateOK], { outcome: 'success', bit: 60 });
  roundTrip(7, {}, [gateOK, ...Array.from({ length: 24 }, () => KEY.OK), { type: 'tick', frames: 1, nowMs: 8001 }, gateOK], { outcome: 'failure', bit: 61 });
});

test('release slot 8: OK-hold adds +3 per frame (keyup clears the @0xbcae0 stamp); win 62, timeout 63; slot 9 = 8 s', () => {
  roundTrip(8, {}, [gateOK, KEY.OK, { type: 'tick', frames: 40, nowMs: 900 }, gateOK], { outcome: 'success', bit: 62 });
  roundTrip(8, {}, [gateOK, KEY.OK, { type: 'keyup', key: KEY.OK }, tick(1, 1), { type: 'tick', frames: 1, nowMs: 10001 }, gateOK], { outcome: 'failure', bit: 63 });
  roundTrip(9, {}, [gateOK, KEY.OK, { type: 'tick', frames: 40, nowMs: 700 }, gateOK], { outcome: 'success', bit: 64 });
  roundTrip(9, {}, [gateOK, { type: 'tick', frames: 1, nowMs: 8001 }, gateOK], { outcome: 'failure', bit: 65 });
});

/* ---------- Grasp (slot 10) — the render-time swap ---------- */

function graspScript() {
  const keys = [];
  const tiles = GRASP_ARRAY.map((_, i) => i);
  let cur = 0;
  const move = (to) => {
    while (cur !== to) {
      if (cur % 4 > to % 4) { keys.push(KEY.LEFT); cur -= 1; }
      else if (cur % 4 < to % 4) { keys.push(KEY.RIGHT); cur += 1; }
      else if (cur + 4 <= 15 && to >= cur + 4) { keys.push(KEY.DOWN); cur += 4; }
      else if (cur - 4 >= 0 && to <= cur - 4) { keys.push(KEY.UP); cur -= 4; }
      else throw new Error('grasp move: unreachable cell');
    }
  };
  for (let i = 0; i < 16; i += 1) {
    if (tiles[i] === GRASP_ARRAY[i]) continue;
    const p = tiles.indexOf(GRASP_ARRAY[i]);
    move(i); keys.push(KEY.OK);           // pick A (held = cursor, 0x7db08)
    move(p); keys.push(KEY.OK);           // request swap: [st+0x12]=2 — APPLIED RENDER-TIME
    const t = tiles[i]; tiles[i] = tiles[p]; tiles[p] = t;
    keys.push(tick(1, 1));
  }
  return keys;
}

test('grasp slot 10: solving to GRASP_ARRAY latches bit 66; CLR is ExitMiniGame(0) with FAIL[10]=0xff → NO bit', () => {
  assert.deepEqual([...GRASP_ARRAY], [0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]); // @0xa050c
  assert.equal(graspRealImgIdx(3), 1);   // @0x78d30 verbatim table (dup rows included)
  assert.equal(graspRealImgIdx(2), 2);
  roundTrip(10, {}, [...graspScript(), gateOK], { outcome: 'success', bit: 66 });
  const r = playToOutcome(10, {}, [KEY.CLR]);
  assert.equal(r.state.success, false);
  r.vm.resolveMinigame({ id: 10, outcome: 'failure' });
  assert.equal(r.vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
});

test('grasp swap timing: the second OK only SETS the stage — the swap and the verdict land on the NEXT render tick (0x7cb44 render-time)', () => {
  let st = createMiniGame(10, {});
  st = stepMiniGame(st, KEY.OK).state;                    // held=0
  st = stepMiniGame(st, KEY.DOWN).state;                  // cursor 4
  st = stepMiniGame(st, KEY.OK).state;                    // stage 2 — NOT yet applied
  assert.deepEqual(st.tiles.slice(0, 5), [0, 1, 2, 3, 4], 'no swap on the key frame');
  st = stepMiniGame(st, tick(1, 1)).state;
  assert.deepEqual(st.tiles.slice(0, 5), [4, 1, 2, 3, 0], 'swapped on the render tick');
});

/* ---------- Puzzle (slot 11) — key-time slide ---------- */

const PUZZLE_SOLUTION_ROW0 = [5, 4, 7, 8, 5, 4, 1, 0, 3, 6, 7, 4, 1, 2, 5, 4, 3, 0, 1, 4, 3, 6, 7, 8]; // @0xa04cc row 0, BFS-reversed

test('puzzle slot 11: legal slides only (MovCheck @0x7b588), solved board latches 67, CLR give-up latches nothing', () => {
  assert.equal(PUZZLE_SOLUTION_ROW0.length, 24);
  const inputs = [gateOK, ...PUZZLE_SOLUTION_ROW0.map((m) => 0x31 + m), gateOK];
  const { vm, state } = playToOutcome(11, { start: PUZ_GROUP[0] }, inputs);
  assert.equal(state.success, true);
  assert.deepEqual([...state.tiles], [0, 1, 2, 3, 4, 5, 6, 7, 99]);
  vm.resolveMinigame({ id: 11, outcome: 'success' });
  assert.equal(getSwitchEventRop3(vm.game, 67), 1);
  // illegal slides (not blank-adjacent) do nothing:
  let st = createMiniGame(11, { start: PUZ_GROUP[0] });
  const before = st.tiles.join();
  st = stepMiniGame(st, 0x31).state; // cell 0, blank at 8 — illegal
  assert.equal(st.tiles.join(), before);
  const r = playToOutcome(11, { start: PUZ_GROUP[0] }, [gateOK, KEY.CLR]);
  assert.equal(r.state.success, false);
  r.vm.resolveMinigame({ id: 11, outcome: 'failure' });
  assert.equal(r.vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
});

/* ---------- Peeks (slots 1/12) ---------- */

test('peeks: slot 1 CLR exits via SUCCESS, slot 12 via FAILURE (the documented asymmetry) — both latch NOTHING; the peek leaves the room clock RUNNING', () => {
  const v1 = launchViaVm(1);
  const r1 = stepMiniGame(createMiniGame(1, { answer: [0, 5, 1, 2] }), KEY.CLR);
  assert.equal(r1.done, true);
  assert.equal(r1.state.success, true, '0x7da60 mov r0,#1 → Exit(1)');
  v1.resolveMinigame({ id: 1, outcome: 'success' });
  assert.equal(v1.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
  const vm = syntheticSession({ conds: ['00'], funcs: ['170cff'] });
  vm.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  vm.enterMap(0);
  vm.tick();
  assert.equal(vm.wait, 'minigame');
  assert.equal(vm.game.timer2.paused, false, 'LoadMiniGame @0x7d068 cmp #0xc/cmpne #1: ids {1,12} do not pause the clock');
  const r12 = stepMiniGame(createMiniGame(12, {}), KEY.CLR);
  assert.equal(r12.state.success, false, '0x7d8d8 mov r0,#0 → Exit(0)');
  vm.resolveMinigame({ id: 12, outcome: 'failure' });
  assert.equal(vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
  for (let b = 51; b <= 74; b += 1) assert.equal(getSwitchEventRop3(vm.game, b), 0, 'peek exits latch no bits');
});

/* ---------- the NEW battle pair (op46/op47) ---------- */

test('battle pair: full lifecycle — start creates i/MGR_BATTLE + the byte model, textbox ops RESTART it, end releases; zero blocking, zero switches', () => {
  const vm = syntheticSession({ conds: ['00'], funcs: ['2f2e'] }); // op47 then op46
  vm.enterMap(0);
  assert.equal(vm.wait, null, 'both handlers return 1 (CONT) — the pair never suspends the interpreter');
  const kinds = vm.effects.filter((e) => e.type === 'battleStart' || e.type === 'battleEnd').map((e) => e.type);
  assert.deepEqual(kinds, ['battleStart', 'battleEnd']);
  assert.equal(vm.game.battle, null, 'the VM released it on op46 (seam)');
  // byte-accurate overlay model driven from the VM effect stream (module mirrors
  // @0x4a0ec/@0x48a78 exactly — including that BOTH halves write +0x76 = −1):
  const ov = battle.battleOverlayFromEffects([
    { type: 'battleStart' },
    { type: 'textbox', battle: 'two' },  // setTextBox_BattleTwo @0x4a2c0 embeds end+start
  ]);
  assert.equal(ov.active, true);
  assert.equal(ov.gbm, 'i/MGR_BATTLE');
  assert.equal(ov.facesReleased, 3, 'releaseAllFaceData runs on start, on end, and on the box restart');
  battle.applyBattleStart(ov);
  assert.equal(ov.gbm, 'i/MGR_BATTLE', 'create is guarded (0x4a108 cmp r3,#0 / bne) — no double alloc');
  assert.equal(ov.uiKind, -1, '+0x76 = 0xff (mvn r1,#0) — the ACTIVE-UI-KIND byte, not a literal 1');
  const plan = battle.describeRoP3BattleDraw(ov, {});
  assert.equal(plan.draws[0].op, 'battleGra');
  assert.equal(plan.draws[0].src, 'i/MGR_BATTLE');
  battle.applyBattleEnd(ov);
  assert.equal(ov.gbm, null, 'Gbm_ReleaseGbmData @0x4a890');
  assert.equal(ov.active, false);
  assert.equal(battle.describeRoP3BattleDraw(ov, {}), null, 'inactive overlay paints nothing');
  // termination is scripted; nothing writes back:
  assert.equal(vm.game.swEventBytes.every((b) => b === 0), true, 'battle ops latch no event bits, ever');
});

test('battle pair on the corpus: op47/op46 are width 0 and the scene walks through the pair with zero halts, waits included', () => {
  const vm = syntheticSession({ conds: ['00'], funcs: ['2e2f'] }); // end-before-start (also shipped: scene 91 has 4 chunk-leading ends)
  vm.enterMap(0);
  assert.equal(vm.error, null, 'zero halts walking through the pair');
  assert.equal(vm.game.battle.active, true, 'the second op47 re-armed the overlay (scripted lifecycle)');
});

/* ---------- the request-and-resume round trip, end to end ---------- */

test('op23/op46/op47 seam against the REAL VM: suspend is honest (ticks stay parked), resume re-enters the origin, and the latched bit gates a re-launch', () => {
  const vm = launchViaVm(11, 0x0b); // scene 85's only backIdx-11 request
  assert.equal(vm.pendingRequest.backImgIdx, 11);
  // several ticks must NOT advance the world or un-park the interpreter:
  for (let i = 0; i < 5; i += 1) vm.tick();
  assert.equal(vm.wait, 'minigame', 'the minigame owns the frame (LoadFrame 6)');
  assert.equal(vm.pendingRequest.slot, 11);
  let st = createMiniGame(11, { start: PUZ_GROUP[0] });
  st = stepMiniGame(st, gateOK).state; // close the intro first
  for (const m of PUZZLE_SOLUTION_ROW0) st = stepMiniGame(st, 0x31 + m).state;
  assert.equal(st.popup, POPUP.SUCCESS);
  st = stepMiniGame(st, gateOK).state;
  assert.equal(st.done, true);
  vm.resolveMinigame({ id: 11, outcome: 'success' });
  assert.equal(getSwitchEventRop3(vm.game, 67), 1);
  // ExitMiniGame only requests loader4; the loader frame re-enters the origin
  // and runs its entry chunk (here empty). A fresh request still re-launches:
  // natively the entry gate that guards op23 is script-side, and the latched
  // bit is the resume signal the conditions watch.
  assert.equal(vm.wait, 'loader');
  vm.tick();
  assert.equal(vm.wait, null, 'the loader frame re-entered the origin room');
  vm.dispatchEvent(ROP3_TRIGGER_OKKEY, 1);
  assert.equal(vm.wait, 'yield');
  vm.tick();
  assert.equal(vm.wait, 'minigame', 'the tail re-launched — exactly why scripts gate on the latched bit');
  const battleVm = syntheticSession({ conds: ['00'], funcs: ['2f2e2f'] });
  battleVm.enterMap(0);
  assert.deepEqual(battleVm.effects.filter((e) => e.type.startsWith('battle')).map((e) => e.type),
    ['battleStart', 'battleEnd', 'battleStart']);
});

/* ---------- alpha domains ---------- */

test('alpha: every painted alpha carries its domain in the FIELD NAME; the legacy shapes throw', () => {
  const f = assertAlphaPct(0x12, 'band');
  assert.equal(f, 0.18, '0x12 in the percent slot is 18% (NOT 18/255 — the old mis-scale)');
  assert.notEqual(f, 0x12 / 255);
  assert.equal(alphaFraction({ alpha255: 0x5a }, 'popImg'), 0x5a / 255); // GM_DrawEffect byte
  assert.throws(() => alphaFraction({ alphaPct: 0xff }, 'band'), RangeError, '0xff in a percent slot wraps to 138/255 natively — scrambled, must throw here');
  assert.throws(() => alphaFraction({ alpha: 0x12 }, 'legacy'), RangeError, 'a bare `alpha` field declares no domain');
  assert.throws(() => alphaFraction({ alphaPct: 50, alpha255: 128 }, 'mixed'), RangeError);
});

// move-back-means: these two tests once pinned a non-native plan (black fill,
// room, an 18 % top band of 60 px, a HUD step, a Map_getDPY *scroll* of the
// imb). MiniGame_Render @0x7dd98 really draws FillRectRGB(0,0,W,H) → the room
// image → DM_FillRectAlphaRGB(0,0,W,H, 0x3c = 60 %, 0) over the WHOLE LCD
// (0x7de84 `mov ip,#0x3c`, h = [_lcdG+0x4e]) → the imb (slots {0,13,14,15} at
// (ox, Map_getDPY) anchor 0x11, {4,5} skipped, else (ox,oy) anchor 0x12) —
// no GameFrame_drawUI. Unicorn-proven in rop3-parity-minigames.
test('painter: MiniGame_Render frame order, slot {4,5} imb exclusion, {0,13,14,15} imb at Map_getDPY, touch-bank popup texts — all domain-named alphas', () => {
  const base = createMiniGame(4, { rng: scriptedRng(0), backImgIdx: 4, showY: 45 });
  const p4 = describeRoP3MinigameDraw(stepMiniGame(base, tick(1, 50)).state, { roomImage: 'mt/IMG_M_02' });
  assert.deepEqual(p4.draws.slice(0, 3).map((d) => d.k), ['fill', 'img', 'fillA']);
  assert.deepEqual(p4.draws[0], { k: 'fill', x: 0, y: 0, w: 240, h: 400, rgb: 0 });
  assert.deepEqual(p4.draws[1], { k: 'img', src: 'room', c: 0, x: 120, y: 45, anchor: 0x11 });
  assert.deepEqual(p4.draws[2], { k: 'fillA', x: 0, y: 0, w: 240, h: 400, alphaPct: 60, rgb: 0 });
  assert.deepEqual(p4.draws[3], { k: 'img', src: 'i/IMG_MINI_B_04', c: 0, x: 120, y: 194, anchor: 0x12 }, 'MiniGame_Render skips the imb for {4,5}; Digi_Render @0x7c344 draws it at (ox, oy−6)');
  const texts = (bank, i) => (bank === 0xb ? ['아날로그 도어락', '자물쇠의;네 자리 번호를 입력하라!', '---'][i] : 'WRONG BANK');
  const a0 = createMiniGame(0, { answer: [1, 2, 4, 5], backImgIdx: 0, dpy: 45, texts });
  const p0 = describeRoP3MinigameDraw(stepMiniGame(a0, tick(1, 50)).state, {});
  assert.deepEqual(p0.draws[3], { k: 'img', src: 'i/IMG_MINI_B_00', c: 0, x: 120, y: 45, anchor: 0x11 });
  const titles = p0.draws.filter((d) => d.k === 'textOutline' || d.k === 'text');
  assert.deepEqual(titles.map((d) => d.text), [[0xb, 0], [0xb, 1], [0xb, 2]], 'DrawPopUp reads t/T_TOUCH_MINI (bank 0xb) on the touch build');
  assert.equal(titles[2].y, 154 + 10 + 2 * 16, 'body2 y = body1 y + 10 + lines·(HEIGHT_HAN+5)');
  for (const plan of [p4, p0]) {
    for (const d of plan.draws) {
      for (const [k, v] of Object.entries(d)) {
        if (/alpha/i.test(k)) {
          assert.ok(k.endsWith('Pct') || k.endsWith('255'), `field ${k} must carry its domain`);
          assert.ok(Number.isInteger(v) && v >= 0 && v <= (k.endsWith('Pct') ? 100 : 255), `${k}=${v} outside ${k.endsWith('Pct') ? 'percent 0..100' : 'byte 0..255'}`);
        }
      }
    }
  }
  const assets = {
    images: {
      'i/MGR_MINI_00': [{ width: 29, height: 24 }, { width: 16, height: 12 }],
      'i/IMG_MINI_B_00': [{ width: 152, height: 219 }],
      'i/MGR_MINI_POP': [{ width: 7, height: 72 }, { width: 113, height: 7 }],
    },
  };
  assert.equal(validateRoP3MinigameArt(p0, assets), true);
  assert.throws(() => validateRoP3MinigameArt(p0, { ...assets, images: { ...assets.images, 'i/MGR_MINI_00': [{ width: 29, height: 24 }, { width: 16, height: 13 }] } }), /i\/MGR_MINI_00\[1\] 16x13 != 16x12/);
  assert.throws(() => validateRoP3MinigameArt(p0, { images: {} }), /art unavailable/);
});

test('painter: a fake 2D context replays the leaf stream; the dim is the full-LCD 60 % DM_FillRectAlphaRGB', () => {
  const calls = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage() { calls.push(['drawImage']); },
  };
  const state = stepMiniGame(createMiniGame(12, {}), tick(1, 50)).state;
  const plan = describeRoP3MinigameDraw(state, {});
  const audit = paintRoP3Minigame(ctx, plan, { images: {} });
  assert.ok(audit.ops >= 4);
  const dim = calls.filter((c) => c[0] === 'fillRect' && c[1] === 0 && c[2] === 0 && c[3] === 240 && c[4] === 400);
  assert.equal(dim.length, 2, 'black fill + the 60 % dim, both full-LCD');
  assert.ok(Math.abs(dim[1][6] - 0.6) < 0.01, 'DM_FillRectAlphaRGB percent 60 (fallback path without pixel access)');
});

/* ---------- touch walk (the host pointer half) ---------- */

test('touch: slot page attachments mirror MiniGame_Initialize; unknown slot fails closed', () => {
  assert.equal(MINI_ACT_BASE, 15000, 'act base 0x3a98');
  assert.deepEqual(stuPagesForSlot(7), SLOT_STU_PAGES[7]);
  assert.deepEqual([0, 13, 14, 15].map((s) => stuPagesForSlot(s).set), [[0], [0], [0], [0]], 'ana siblings share page 0');
  assert.deepEqual(stuPagesForSlot(10), { set: [5], attach: [6] }, 'grasp set+attach');
  assert.deepEqual(stuPagesForSlot(11), { set: [7], attach: [8] }, 'puzzle set+attach');
  assert.deepEqual(stuPagesForSlot(12), { set: [9], attach: [] }, 'rule-compare page 9');
  assert.throws(() => stuPagesForSlot(16), RangeError, 'slot 16 has no stu page');
  assert.throws(() => stuPagesForSlot(61), RangeError, 'id 61 has no stu page');
});

test('touch: popup gate — any tap injects OK; done swallows; zone miss walks', () => {
  const intro = createMiniGame(7, { nowMs: 0 });
  assert.equal(intro.popup, POPUP.INTRO);
  assert.equal(applyMiniPointer(intro, -1).key, KEY.OK, 'intro: even a zone miss closes');
  assert.equal(applyMiniPointer(intro, MINI_ACT_BASE).key, KEY.OK, 'intro: any act closes');
  const done = { ...intro, done: true };
  assert.equal(applyMiniPointer(done, MINI_ACT_BASE).key, null, 'done: no injection');
  const playMiss = applyMiniPointer(stepMiniGame(intro, KEY.OK).state, -1);
  assert.equal(playMiss.key, null, 'play-phase miss walks (no key)');
});

test('touch: press/digi/puzzle/peek play-phase acts inject the native keys', () => {
  const press = stepMiniGame(createMiniGame(7, { nowMs: 0 }), KEY.OK).state;
  assert.equal(press.popup, POPUP.PLAY);
  assert.equal(applyMiniPointer(press, MINI_ACT_BASE).key, KEY.OK, 'press: OK-button act mashes');
  assert.equal(applyMiniPointer(press, MINI_ACT_BASE + 1).key, null, 'press: nothing else reacts (0x7d2d0)');
  const digi = (() => {
    let s = createMiniGame(4, { rng: scriptedRng(0), nowMs: 0 });
    s = stepMiniGame(s, KEY.OK).state; // intro close arms round 1
    for (let i = 0; i < 12; i += 1) s = stepMiniGame(s, tick(1, 0)).state; // idle+prompt+first playback
    return s;
  })();
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 0).key, 0x31, 'digi pad 0 -> 1');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 8).key, 0x39, 'digi pad 8 -> 9');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 9).key, KEY.STAR, 'digi 0x3aa1 -> star');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 10).key, 0x30, 'digi 0x3aa2 -> 0');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 11).key, KEY.HASH, 'digi 0x3aa3 -> hash');
  const puzzle = createMiniGame(11, { start: [0, 1, 2, 3, 4, 5, 6, 99, 7], nowMs: 0 });
  const steppedPuzzle = stepMiniGame(puzzle, KEY.OK).state;
  assert.equal(applyMiniPointer(steppedPuzzle, MINI_ACT_BASE + 7).key, 0x38, 'puzzle cell 7 -> 8');
  assert.equal(applyMiniPointer(steppedPuzzle, MINI_ACT_BASE + 9).key, KEY.CLR, 'puzzle 0x3aa1 -> CLR give-up');
  const peek = createMiniGame(12, {});
  assert.equal(peek.popup, POPUP.PLAY, 'peek skips the intro card');
  assert.equal(applyMiniPointer(peek, MINI_ACT_BASE).key, KEY.CLR, 'peek: the act exits CLR');
  const after = stepMiniGame(peek, applyMiniPointer(peek, MINI_ACT_BASE).key);
  assert.equal(after.done, true, 'peek CLR reaches the exit');
  assert.equal(after.success, false, 'slot 12 CLR exits failure (FAIL 0xff: silent)');
});

test('touch: ana/light/grasp select-then-confirm; release has no zones', () => {
  const ana = createMiniGame(13, { nowMs: 0 });
  const anaPlay = stepMiniGame(ana, KEY.OK).state;
  const first = applyMiniPointer(anaPlay, MINI_ACT_BASE + 3);
  assert.equal(first.key, KEY.OK, 'ana cell tap injects OK');
  assert.equal(first.state.cursor, 3, '...after moving the cursor (single-tap toggle)');
  const submit = applyMiniPointer(anaPlay, MINI_ACT_BASE + 10);
  assert.equal(submit.key, KEY.OK, 'ana SUBMIT injects OK');
  assert.equal(submit.state.armed, 1, '...after arming');
  const light = stepMiniGame(createMiniGame(2, { rng: scriptedRng(1), nowMs: 0 }), KEY.OK).state;
  const sel = applyMiniPointer(light, MINI_ACT_BASE + 4);
  assert.equal(sel.key, null, 'light first tap only selects the combo');
  assert.equal(sel.state.combo, 4);
  assert.equal(applyMiniPointer(sel.state, MINI_ACT_BASE + 4).key, KEY.OK, 'light second tap on the same combo inputs it');
  const grasp = createMiniGame(10, { nowMs: 0 });
  const g1 = applyMiniPointer(grasp, MINI_ACT_BASE + 5);
  assert.equal(g1.key, null, 'grasp first tap only moves the cursor');
  assert.equal(g1.state.cursor, 5);
  assert.equal(applyMiniPointer(g1.state, MINI_ACT_BASE + 5).key, KEY.OK, 'grasp double-tap confirms');
  assert.equal(applyMiniPointer(grasp, MINI_ACT_BASE + 16).key, KEY.CLR, 'grasp 0x3aa8 -> CLR give-up');
  const release = stepMiniGame(createMiniGame(8, { nowMs: 0 }), KEY.OK).state;
  assert.equal(applyMiniPointer(release, MINI_ACT_BASE).key, null, 'release: MiniGame_checkTouchPoint routine 0x7d1d0 is a no-op — the press half is MainFrame_setTouchPointTime (pointTimePressKey)');
});

test('[P3-C39] MainFrame_setTouchPointTime @0x6e3b8: slots 8/9 press OK at the touch-down on act 15000; the held frames gain, the release stops it', () => {
  for (const slot of [8, 9]) {
    assert.equal(pointTimePressKey(slot, MINI_ACT_BASE), KEY.OK, `slot ${slot} act 15000 (Unicorn: KeyPressed(-5))`);
    for (const act of [MINI_ACT_BASE + 1, -1]) assert.equal(pointTimePressKey(slot, act), null, `slot ${slot} act ${act}`);
  }
  for (const slot of [0, 2, 4, 6, 7, 10, 11, 12]) assert.equal(pointTimePressKey(slot, MINI_ACT_BASE), null, `slot ${slot} (ElementPointXY)`);
  for (const slot of [8, 9]) {
    let s = stepMiniGame(createMiniGame(slot, { nowMs: 0 }), KEY.OK).state; // INTRO closed
    s = miniKeyPressed(s, pointTimePressKey(slot, MINI_ACT_BASE), 100);  // the press half
    s = miniTouch(s, MINI_ACT_BASE);                                      // the frame half (no-op in play)
    const held = []; for (let f = 1; f <= 5; f += 1) { s = miniFrame(s, 100 + 50 * f).state; held.push(s.gauge); }
    assert.deepEqual(held, [3, 6, 9, 12, 15], 'Release_Render gagePlus(3) per held frame (@0x7c178-@0x7c184)');
    s = miniKeyReleased(s); // setTouchReleaseTime @0x6e39c
    const g = s.gauge; s = miniFrame(s, 400).state;
    assert.ok(s.gauge <= g, 'no gain after the release');
    let t = stepMiniGame(createMiniGame(slot, { nowMs: 0 }), KEY.OK).state; // HEAD: touch only
    t = miniTouch(t, MINI_ACT_BASE);
    for (let f = 1; f <= 5; f += 1) t = miniFrame(t, 100 + 50 * f).state;
    assert.equal(t.gauge, 0, 'without the press half a touch never stamps _lMouseCTime');
    let u = createMiniGame(slot, { nowMs: 0 }); // INTRO: press + preamble close once, no stamp
    u = miniKeyPressed(u, KEY.OK, 10); u = miniTouch(u, MINI_ACT_BASE); u = miniFrame(u, 60).state;
    assert.equal(u.popup, POPUP.PLAY); assert.equal(u.gauge, 0);
  }
});

/* ---------- [P3-C20/ACR-03] the minigame return parks on its authored text --- */

test('[P3-C20/ACR-03] slot 13\'s scene-78 return parks on its authored text with the SUC/FAIL bit still set', () => {
  const world = loadWorld();
  const cases = [
    { outcome: 'success', bit: 69, otherBit: 70, textId: 62 },
    { outcome: 'failure', bit: 70, otherBit: 69, textId: 57 },
  ];
  for (const { outcome, bit, otherBit, textId } of cases) {
    const s = newSession(world);
    // Scene 78 entry gates the op23[13] request behind switch 491; set the bit
    // natively BEFORE the entry script runs.
    s.game.swEventBytes[491 >> 3] |= 1 << (491 & 7);
    s.loadMap(78);
    drainToBoundary(s);
    // The scene-78 OK event 9 arms the minigame request; the next boundary is it.
    s.dispatchEvent(ROP3_TRIGGER_OKKEY, 9);
    const b = drainToBoundary(s);
    assert.deepEqual(b, { boundary: 'minigame' }, `${outcome}: the entry reaches the minigame request`);
    assert.equal(s.pendingRequest.slot, 13, `${outcome}: slot 13`);
    // ExitMiniGame only requests loader4; the NEXT frame re-enters the origin
    // and its entry parks on screenFx first (the origin cover/ramp).
    s.resolveMinigame({ id: 13, outcome });
    assert.equal(s.wait, 'loader', `${outcome}: ExitMiniGame requests the loader @0x7d5a0`);
    let n = 0;
    while (n < 400 && s.wait !== 'dialogue') { frame(s); n += 1; }
    assert.equal(s.wait, 'dialogue', `${outcome}: the re-entry parks on its authored text`);
    assert.equal(s.dialogue.textId, textId, `${outcome}: first authored text`);
    assert.equal(s.dialogue.opcode, 56, `${outcome}: op56 tap box`);
    assert.equal(s.dialogue.dwell, null, `${outcome}: tap box carries no dwell`);
    assert.equal(getSwitchEventRop3(s.game, bit), 1, `${outcome}: SUC/FAIL bit ${bit} still set at the park`);
    assert.equal(getSwitchEventRop3(s.game, otherBit), 0, `${outcome}: the other bit stays clear`);
    for (let i = 0; i < 30; i += 1) frame(s);
    assert.equal(s.wait, 'dialogue', `${outcome}: 30 frames leave the box parked (tickMovie @0x49f94)`);
    assert.equal(s.dialogue.textId, textId, `${outcome}: the text did not advance without a key`);
  }
});

test('[P3-C31] DG-006: LoadMiniGame and ExitMiniGame never touch _iMiniMapIdx (0xbe365, not _iCurMiniIdx 0xbe424)', () => {
  // [SCR[5], op23 bytes, slot, s8 backdrop]: Grasp10 `17 0a ff` (scene 63 c24/c25
  // ships it; DG-006's example room 13) and Digi4 `17 04 04` (scene 41 c27, SCR[5] 10).
  for (const [b5, fn, slot, back] of [[13, '170aff', 10, -1], [10, '170404', 4, 4]]) {
    const g = syntheticSession({ conds: ['00'], funcs: [fn], header: { room: 0, b5 } });
    g.enterMap(0);
    assert.equal(g.game.miniMapIdx, b5, 'Map_eventSceneInfo @0x72308');
    g.tick();
    assert.equal(g.wait, 'minigame');
    assert.equal(g.game.miniIdx, slot, 'LoadMiniGame @0x7d0a8: the SLOT');
    assert.equal(g.game.backImgIdx, back, 'LoadMiniGame @0x7d0b0: s8 backdrop');
    assert.equal(g.game.miniMapIdx, b5, 'the launch leaves _iMiniMapIdx alone');
    g.resolveMinigame({ id: slot, outcome: 'failure' });
    assert.equal(g.game.miniIdx, slot, 'ExitMiniGame/Finalize never store _iCurMiniIdx');
    assert.equal(g.game.backImgIdx, back, '… nor _iBackImgIdx');
    assert.equal(g.game.miniMapIdx, b5, 'exit + origin re-entry: the same SCR[5]');
  }
});
});

// --- tests/rop3-netpackets.test.js ---
await __suiteDescribe("rop3-netpackets", async () => {
/** GAME-PACK 3 (RoP3) server-packet layer proofs (node only) — PB-N3.
 *
 *  Every expectation is derived from guest3.arm32 (= v6 APK
 *  assets/guest/libroomofprey3.arm32): the packet bodies were re-read
 *  this batch and then EXECUTED under Unicorn (Guest3 harness) with the
 *  socket/sprintf layer stubbed — the frames, grant vectors, survey
 *  answers and DSP maps asserted here are the guest's own outputs.
 *  The offline-service expectations encode user decision D1 (local
 *  success semantics; ranking boards show only locally played records).
 */


function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
  };
}

function globalsWith(over = {}) {
  const g = createRoP3NetGlobals();
  rop3NetInitGlobal(g);
  Object.assign(g, over);
  return g;
}

function be32(v) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setInt32(0, v, false);
  return b;
}

function surveyPacket(a, b) {
  const pkt = new Uint8Array(9);
  pkt.set(be32(a), 1);
  pkt.set(be32(b), 5);
  return pkt;
}

/* ------------------------------- senders -------------------------------- */

test('sendRank frames: RANKING line per rankType, full 0x200 write (native probe)', () => {
  assert.deepEqual([...ROP3_CASH_PRICE], [500, 500, 500, 700, 1200]);
  const g = globalsWith();
  const live = {
    playTimeMs: 123456, rankTimer: 600, percent: 45, clearCnt: 3, phone: '0101234',
  };
  rop3SetRankType(g, 0);
  rop3SetMyData(g, live);
  for (let i = 0; i < 10; i += 1) g.svAnswers[i] = i + 1;
  const r0 = rop3SendRank(g);
  // Guest-executed frames (nENCRYPTER key '1234'; plaintext param is
  // '/skt/wipi/359999|45|3|600|1|2|3|4|5|6|7|8|9|10', min = phone).
  assert.equal(r0.text, 'RANKING gameid=pr3&action=S|R|B1/3&param=1D405F451D445D415B1C07040B0A0D084E07014D014F0201024F054D004F074D064F014D044F034D0A4F0D4D030313&alias=pt&min=0101234\n');
  assert.equal(r0.frame.length, ROP3_RANK_FRAME_BYTES);
  assert.equal(r0.frame[r0.text.length], 0);
  assert.deepEqual(r0.calls.map((c) => c[0]), ['MX_netSocketWrite']);
  assert.equal(r0.calls[0][2], 0x200);
  assert.equal(r0.calls[0][3], 1);
  rop3SetRankType(g, 1);
  rop3SetMyData(g, live);
  // _iClearCnt=3 -> playTime 359999 for EVERY rankType (gate is s8(_iClearCnt)==1
  // @0x7fbac, not rankType): the rt plaintext equals the pt one.
  assert.equal(
    rop3SendRank(g).text,
    'RANKING gameid=pr3&action=S|R|B1/3&param=1D405F451D445D415B1C07040B0A0D084E07014D014F0201024F054D004F074D064F014D044F034D0A4F0D4D030313&alias=rt&min=0101234\n',
  );
  rop3SetRankType(g, 2);
  rop3SetMyData(g, live);
  assert.equal(
    rop3SendRank(g).text,
    'RANKING gameid=pr3&action=S&param=1D405F451D445D415B1C07040B0A0D084E07014D014F0201024F054D004F074D064F014D044F034D0A4F0D4D030313&alias=survey&min=0101234\n',
  );
  rop3SetRankType(g, -1);
  assert.throws(() => rop3SendRank(g), RangeError);
});

test('setMyData @0x7fb98: _cRankData[0] writes, clearCnt==1 playTime gate, connType==8 survey tail', () => {
  const g = globalsWith();
  rop3SetRankType(g, 0);
  rop3SetMyData(g, { playTimeMs: 999000, rankTimer: 42, percent: 7, clearCnt: 2 });
  assert.equal(g.records[0].playTime, 359999); // 0x57e3f literal (clearCnt != 1)
  assert.equal(g.records[0].timer, 42);
  assert.equal(g.records[0].percent, 7);
  assert.equal(g.records[0].clearCnt, 2);
  assert.equal(g.myData.playTime, 359999);
  assert.equal(g.myData.rankTimer, 42);
  assert.equal(g.myData.percent, 7);
  rop3SetRankType(g, 1);
  rop3SetMyData(g, { playTimeMs: 123999, rankTimer: 42, percent: 7, clearCnt: 1 });
  assert.equal(g.records[0].playTime, 123); // trunc(ms/1000), whatever the rankType
  assert.equal(g.myData.playTime, 123);
  // the survey tail is gated on s8(_iConnType)==8 (@0x7fbec), NOT clearCnt
  const g2 = globalsWith();
  const noTail = rop3SetMyData(g2, {
    playTimeMs: 0, percent: 0, clearCnt: 8, surveyQIdx: 3, selectAnswer0: 2, selectAnswer1: 4,
  });
  assert.equal(noTail.svWrites.length, 0, 'clearCnt 8 alone -> no write');
  assert.equal(noTail.saveCash, false);
  const tail = rop3SetMyData(g2, {
    playTimeMs: 0, percent: 0, clearCnt: 8, connType: 8, surveyQIdx: 3, selectAnswer0: 2, selectAnswer1: 4,
  });
  assert.equal(g2.svAnswers[3], 2);
  assert.equal(g2.svAnswers[4], 4);
  assert.equal(tail.saveCash, true);
});

test('sendCommonServer frames: survey date, SMS agree, zero frame; write gate', () => {
  const g = globalsWith();
  rop3SetServerType(g, 5);
  const date = rop3SendCommon(g, {});
  assert.equal(date.text, 'GET_SERVER_DATE');
  assert.equal(date.frame.length, ROP3_COMMON_FRAME_BYTES);
  rop3SetServerType(g, 4);
  g.smsAccept = 1;
  assert.equal(
    rop3SendCommon(g, { phone: '0101234', model: 'LOCALMODEL' }).text,
    'SMSAGREE 0101234 G1000142 Y LOCALMODEL',
  );
  g.smsAccept = 0;
  assert.equal(
    rop3SendCommon(g, { phone: '', model: 'M' }).text,
    'SMSAGREE  G1000142 N M',
  );
  rop3SetServerType(g, 1);
  const zero = rop3SendCommon(g, {});
  assert.equal(zero.text, '');
  assert.ok(zero.frame.every((b) => b === 0));
  // NET_write gate @0x7f8d0: -0x13 or >0 ok, else Error (23 for type 4).
  rop3SetServerType(g, 0);
  assert.equal(rop3CommonWriteOutcome(g, -0x13).kind, 'sent');
  assert.equal(rop3CommonWriteOutcome(g, 3).kind, 'sent');
  assert.equal(rop3CommonWriteOutcome(g, 0).to, 2);
  rop3SetServerType(g, 4);
  assert.equal(rop3CommonWriteOutcome(g, -7).to, 23);
});

test('leaf parsers: ATOI digit run and big-endian JavaByteToInt32', () => {
  // Guest-executed ATOI @0x7ed28 vectors (no sign, u32 wrap).
  assert.equal(rop3Atoi('77:88'), 77);
  assert.equal(rop3Atoi('x9'), 0);
  assert.equal(rop3Atoi(''), 0);
  assert.equal(rop3Atoi('-5'), 0);
  assert.equal(rop3Atoi('-9'), 0);
  assert.equal(rop3Atoi('12a3'), 12);
  assert.equal(rop3Atoi('4294967296'), 0);
  assert.equal(rop3Atoi('2147483648'), -2147483648);
  assert.equal(rop3Atoi('9999999999'), 1410065407);
  assert.equal(rop3JavaByteToInt32(new Uint8Array([0, 0, 0x07, 0xda]), 0), 2010);
  assert.equal(rop3JavaByteToInt32(new Uint8Array([0xff, 0, 0, 0]), 0), -16777216);
});

test('rank param encryption: nENCRYPTER_Encrypt2 vectors (key 1234)', () => {
  assert.equal(rop3EncryptRankParam(''), '00');
  assert.equal(rop3EncryptRankParam('A'), '7332');
  assert.equal(rop3EncryptRankParam('/skt/wipi/1'), '1D405F451D445D415B1C052D');
  assert.equal(rop3EncryptRankParam('hello world'), '5A56585D5D13435E405F502D');
});

/* ------------------------------ receiving ------------------------------- */

test('Rank_onReceiveData: magic, rankType+3 state, survey state 8 (native probe)', () => {
  const payload = new TextEncoder().encode('S\x00\x001:2:3:4:5:66:77:88:99\n');
  const g = globalsWith();
  rop3SetRankType(g, 0);
  const r = rop3RankOnReceive(g, payload);
  assert.equal(r.to, 3);
  assert.equal(r.ret, 1);
  assert.equal(g.records[0].rankNum, 77); // token after the counter==5 colon
  rop3SetRankType(g, 1);
  assert.equal(rop3RankOnReceive(g, payload).to, 4);
  const g2 = globalsWith();
  rop3SetRankType(g2, 2);
  const r2 = rop3RankOnReceive(g2, payload);
  assert.equal(r2.to, 8);
  assert.equal(g2.records[0].rankNum, 0); // no decoding for rankType 2
  const bad = rop3RankOnReceive(g2, new TextEncoder().encode('X\x00\x00abc'));
  assert.equal(bad.kind, 'error');
  assert.equal(bad.to, 2);
  assert.equal(bad.ret, 0);
});

test('decoding: counter-6 count byte and the record list (guest-executed)', () => {
  const enc = (s) => new TextEncoder().encode(s);
  // rankType 0, one list row (native probe vector).
  const g = globalsWith();
  rop3SetRankType(g, 0);
  rop3DecodeRank(g, enc('S:a:b:c:d:e:77\n:12\n:x:111\n01012345678\n222\n33\n44\n'));
  assert.equal(g.rankCount, 1); // ONE byte after the counter-6 colon
  assert.deepEqual(g.records[0], { rankNum: 77, playTime: 0, percent: 0, clearCnt: 0, phone: '', timer: 0 });
  assert.deepEqual(g.records[1], { rankNum: 111, playTime: 222, percent: 33, clearCnt: 44, phone: '5678', timer: 0 });
  assert.deepEqual(g.records[2], { rankNum: 0, playTime: 0, percent: 0, clearCnt: 0, phone: '', timer: 0 });
  // rankType 1: the third token is the rank timer instead.
  const g1 = globalsWith();
  rop3SetRankType(g1, 1);
  rop3DecodeRank(g1, enc('S:a:b:c:d:e:77\n:12\n:x:111\n01012345678\n222\n33\n44\n'));
  assert.deepEqual(g1.records[1], { rankNum: 111, playTime: 0, percent: 0, clearCnt: 0, phone: '5678', timer: 222 });
  // Two rows, rankType 0 (native probe vector).
  const g2 = globalsWith();
  rop3SetRankType(g2, 0);
  rop3DecodeRank(g2, enc('S:a:b:c:d:e:55\n:22\n:x:111\n01012345678\n222\n33\n44\n555\n01099998888\n666\n77\n88\n'));
  assert.equal(g2.rankCount, 2);
  assert.deepEqual(g2.records[1], { rankNum: 111, playTime: 222, percent: 33, clearCnt: 44, phone: '5678', timer: 0 });
  assert.deepEqual(g2.records[2], { rankNum: 555, playTime: 666, percent: 77, clearCnt: 88, phone: '8888', timer: 0 });
  // Count 0: no list rows at all.
  const g3 = globalsWith();
  rop3SetRankType(g3, 0);
  rop3DecodeRank(g3, enc('S:a:b:c:d:e:55\n:02\n:x:111\n01012345678\n222\n33\n44\n'));
  assert.equal(g3.rankCount, 0);
  assert.equal(g3.records[1].rankNum, 0);
});

test('Common_onReceiveData type 1: buyComp grant on byte<=1, Error above (native probe)', () => {
  const g = globalsWith();
  rop3SetServerType(g, 1);
  g.selIdx = 2;
  const ok = rop3CommonOnReceive(g, new Uint8Array([0]));
  assert.equal(ok.to, 12);
  assert.deepEqual(g.cash, [0, 0, 1, 2, 2]);
  assert.deepEqual(g.collItem, [0, 1, 0, 0]);
  assert.deepEqual([...ok.popups], [0xa7]);
  assert.deepEqual(ok.calls.map((c) => c[0]), [
    'GameData_setCashSwitch', 'GameData_saveType', 'NetMenu_changeNetState', 'Network_Close',
  ]);
  const g2 = globalsWith();
  rop3SetServerType(g2, 1);
  assert.equal(rop3CommonOnReceive(g2, new Uint8Array([1])).to, 12);
  const err = rop3CommonOnReceive(g2, new Uint8Array([2]));
  assert.equal(err.kind, 'error');
  assert.equal(err.to, 2);
  assert.equal(rop3CommonOnReceive(g2, new Uint8Array([0x80])).kind, 'error');
});

test('Common_onReceiveData type 4/5: SMS 21/22, survey open + state 5', () => {
  const g = globalsWith();
  rop3SetServerType(g, 4);
  g.smsAccept = 1;
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([2])).to, 21);
  g.smsAccept = 0;
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([3])).to, 22);
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([4])).to, 23); // SMS Error state
  rop3SetServerType(g, 5);
  const s = rop3CommonOnReceive(g, surveyPacket(2010, 7));
  assert.equal(s.to, 5);
  assert.equal(s.answer, 0);
  assert.equal(g.surveyAnswer, 0);
  rop3SetServerType(g, 0);
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([0])).kind, 'ignored');
});

test('setOpenSurvey answer matrix (NetMenu_setOpenSurvey @0x82308)', () => {
  const cases = [
    [2010, 5, 5], [2010, 6, 0], [2010, 9, 0], [2010, 10, 1], [2010, 12, 1], [2010, 13, 5],
    [2011, 0, 5], [2011, 1, 2], [2011, 3, 2], [2011, 4, 3], [2011, 6, 3],
    [2011, 7, 4], [2011, 9, 4], [2011, 10, 5], [2012, 7, 5], [0, 0, 5],
  ];
  for (const [a, b, want] of cases) assert.equal(rop3SurveyAnswerFor(a, b), want, `${a}/${b}`);
  const g = globalsWith();
  rop3SetOpenSurvey(g, 2011, 8);
  assert.equal(g.surveyAnswer, 4);
  assert.equal(g.surveyA, 2011);
});

test('netLibCB dispatch: event1 send split, receive routing, persistence', () => {
  const g = globalsWith();
  rop3SetServerType(g, 0);
  rop3SetRankType(g, 0);
  assert.equal(rop3NetLibCB(g, 1, 0, null).kind, 'rank-frame');
  rop3SetServerType(g, 5);
  assert.equal(rop3NetLibCB(g, 1, 0, null).text, 'GET_SERVER_DATE');
  assert.equal(rop3NetLibCB(g, 1, 4, null).kind, 'error'); // r1!=0 -> Error
  assert.equal(rop3NetLibCB(g, 0x0a, 0, null).kind, 'error'); // len<=0
  assert.equal(rop3NetLibCB(g, 7, 0, null).kind, 'ignored');
  // Event 1 stores 1 in the conn byte (@0x7fad0); Close stores 0.
  assert.equal(g.connFlag, 1);
  // Rank receive closes afterwards; purchase receive (type 1) persists.
  rop3SetServerType(g, 0);
  rop3SetRankType(g, 0);
  const rank = rop3NetLibCB(g, 0x0a, 4, new TextEncoder().encode('S\x00\x00x'));
  assert.equal(rank.to, 3);
  assert.equal(rank.tailClose, true);
  assert.equal(g.connFlag, 0);
  const g2 = globalsWith();
  rop3SetServerType(g2, 1);
  g2.selIdx = 0;
  const buy = rop3NetLibCB(g2, 0x0a, 1, new Uint8Array([0]));
  assert.equal(buy.to, 12);
  // tailClose is only the netLibCB packet tail: buyComp's own
  // Network_Close still runs (and is in the call trace).
  assert.equal(buy.tailClose, false);
  assert.ok(buy.calls.some((c) => c[0] === 'Network_Close'));
  assert.deepEqual(g2.cash, [1, 0, 0, 0, 2]);
});

/* --------------------------- purchase chain ----------------------------- */

test('setCashSwitch(sel,1) probe vectors and the coll-item tail', () => {
  const want = [
    [1, 0, 0, 0, 2], [0, 1, 0, 2, 2], [0, 0, 1, 2, 2], [0, 1, 1, 1, 2], [1, 1, 1, 1, 1],
  ];
  for (let sel = 0; sel < 5; sel += 1) {
    const g = globalsWith();
    rop3ApplyCashSwitch(g, sel, 1);
    assert.deepEqual(g.cash, want[sel], `sel=${sel}`);
  }
  const g = globalsWith();
  g.collItem[0] = 1; // already granted: no second popup
  const r = rop3ApplyCashSwitch(g, 3, 1);
  assert.deepEqual([...r.popups], [0xa7]);
  const out = globalsWith();
  rop3ApplyCashSwitch(out, 5, 1);
  rop3ApplyCashSwitch(out, -1, 1);
  assert.deepEqual(out.cash, [0, 0, 0, 0, 0]); // out of range: no grant
  const v2 = globalsWith();
  rop3ApplyCashSwitch(v2, 1, 2);
  assert.deepEqual(v2.cash, [0, 2, 0, 2, 2]); // collection-reward arm
});

test('MTX_Result_CB: -9/0 complete via saveType(1)+state12, others Error (native probe)', () => {
  for (const code of [-9, 0]) {
    const g = globalsWith();
    const r = rop3MtxResult(g, code, 0);
    assert.equal(r.to, 12);
    assert.deepEqual(g.cash, [1, 0, 0, 0, 2]);
    assert.ok(r.calls.some((c) => c[0] === 'GameData_saveType' && c[1] === 1));
  }
  for (const code of [1, -1, 9]) {
    const g = globalsWith();
    const r = rop3MtxResult(g, code, 0);
    assert.equal(r.kind, 'error');
    assert.deepEqual(g.cash, [0, 0, 0, 0, 0]);
    assert.ok(!r.calls.some((c) => c[0] === 'GameData_saveType'));
  }
  const g = globalsWith();
  assert.equal(rop3BuyComp(g, 4).to, 12);
  assert.deepEqual(g.cash, [1, 1, 1, 1, 1]);
});

/* --------------------------------- DSP ---------------------------------- */

test('Dsp_result map: Close+state, Close-only, and the silent out-of-map (native probe)', () => {
  const want = { 0: 35, 1: 40, 2: 41, 3: null, 4: 42, 5: null, 6: 38, 7: 43 };
  for (const [word, to] of Object.entries(want)) {
    const g = globalsWith();
    g.dspResultWord = Number(word);
    const r = rop3DspResult(g);
    assert.equal(r.to, to, `word=${word}`);
    assert.equal(r.calls[0][0], 'DSP_Close');
  }
  const g = globalsWith();
  g.dspResultWord = 8;
  assert.equal(rop3DspResult(g).kind, 'ignored');
  assert.equal(rop3DspResult(g).calls.length, 0);
});

test('DSPLibCB dispatch: upload chain, state 37, finish/delete, finished gate', () => {
  const run = (ev, res, word = 0) => {
    const g = globalsWith();
    g.dspResultWord = word;
    return { g, r: rop3DspLibCB(g, ev, res) };
  };
  assert.equal(run(1, 0, 0).r.calls[0][0], 'DSP_UploadCheck');
  assert.equal(run(1, 0, 1).r.calls[0][0], 'DSP_SaveFileList');
  assert.equal(run(1, 0, 5).r.kind, 'ignored');
  const failed = run(1, 3, 0);
  assert.equal(failed.g.dspResultWord, 2);
  // Full native call vector (DSPLibCB @0x3796c: r0=1 into Dsp_Error).
  assert.deepEqual(failed.r.calls, [['Dsp_Error', 1], ['DSP_Close']]);
  assert.equal(run(2, 0).r.to, 37);
  assert.equal(run(3, 0).r.calls[0][0], 'DSP_Upload');
  assert.equal(run(4, 0).r.calls[0][0], 'DSP_Finish');
  assert.equal(run(5, 0).r.calls[0][0], 'DSP_Delete');
  assert.equal(run(6, 0).r.calls[0][0], 'DSP_Finish');
  assert.equal(run(8, 0).r.calls[0][0], 'DSP_Close');
  assert.equal(run(0, 0).r.kind, 'ignored');
  assert.equal(run(9, 0).r.kind, 'ignored');
  assert.equal(run(2, -110).r.kind, 'ignored');
  assert.deepEqual(run(3, -1).r.calls, [['Dsp_Error', 3]]);
  const done = run(7, 0, 0);
  assert.equal(done.g.dspFinished, true);
  assert.equal(done.r.to, 35); // Dsp_result with word 0
  assert.equal(rop3DspLibCB(done.g, 3, 0).kind, 'ignored'); // finished gate
});

/* ---------------------------- offline service --------------------------- */

test('offline service (D1): deferred local answers, played-only rankings', async () => {
  const queue = [];
  const defer = (fn) => queue.push(fn);
  const storage = fakeStorage();
  const svc = createRoP3OfflineService({ storage, defer, now: () => new Date(2026, 9, 17) });
  assert.deepEqual(Object.keys(ROP3_OFFLINE_POLICY).map(Number), [0, 1, 4, 5]);
  assert.throws(() => svc.request(9, {}, () => {}), RangeError);
  assert.throws(() => svc.request(2, {}, () => {}), RangeError);

  const ask = (type, payload) => new Promise((resolve) => {
    svc.request(type, payload, resolve);
    assert.equal(queue.length > 0, true); // never synchronous
    while (queue.length) queue.shift()();
  });

  // Ranking: empty until a record was actually played; boards isolated.
  assert.deepEqual((await ask(0, { rankType: 0 })).rows, []);
  svc.rankingStore.record(0, {
    rankNum: 1, playTime: 1200, percent: 50, clearCnt: 2, phone: '010', timer: 600,
  });
  const board = await ask(0, { rankType: 0 });
  assert.equal(board.rows.length, 1);
  assert.equal(board.rows[0].playTime, 1200);
  assert.deepEqual((await ask(0, { rankType: 1 })).rows, []);
  assert.throws(() => svc.rankingStore.record(0, { rankNum: -1 }), RangeError);
  // One entry per board: the latest played submission replaces the old one.
  svc.rankingStore.record(0, {
    rankNum: 1, playTime: 999, percent: 60, clearCnt: 3, phone: '010', timer: 600,
  });
  const latest = svc.rankingStore.read(0);
  assert.equal(latest.length, 1);
  assert.equal(latest[0].playTime, 999);

  // Purchase: the MTX completion code only; survey: the local-server-date path.
  const buy = await ask(1, { selIdx: 3 });
  assert.equal(buy.result, 0);
  assert.equal(buy.selIdx, 3);
  const survey = await ask(5, {});
  const g = globalsWith();
  rop3SetServerType(g, 5);
  assert.equal(rop3CommonOnReceive(g, survey.packet).answer, 5);
  assert.equal(g.surveyA, 2026);
  assert.equal(g.surveyB, 10);
  // A 2010.7 local date is inside the native window -> answer 0 (rop3SurveyAnswerFor).
  const svc2010 = createRoP3OfflineService({ storage: fakeStorage(), defer, now: () => new Date(2010, 6, 1) });
  const survey2010 = await new Promise((resolve) => {
    svc2010.request(5, {}, resolve);
    while (queue.length) queue.shift()();
  });
  const g2010 = globalsWith();
  rop3SetServerType(g2010, 5);
  assert.equal(rop3CommonOnReceive(g2010, survey2010.packet).answer, 0);
  const sms = await ask(4, {});
  rop3SetServerType(g, 4);
  g.smsAccept = 1;
  assert.equal(rop3CommonOnReceive(g, sms.packet).to, 21);
});

test('ranking store validates its payload (fail closed, never invented)', () => {
  const bad = fakeStorage({ 'rop3:offline:rankings:v1': '{"0":[{"rankNum":"x"}]}' });
  assert.throws(() => createRoP3RankingStore(bad).read(0), RangeError);
  const fresh = createRoP3RankingStore(fakeStorage());
  assert.deepEqual(fresh.read(0), []);
});

/* ------------------------- persistence (saveType 1) --------------------- */

test('purchase persists through saveType(1): cash+item lanes, reload matches', () => {
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  const g = globalsWith();
  const grant = rop3MtxResult(g, 0, 2);
  assert.equal(grant.to, 12);
  assert.equal(saves.saveCashPurchase({ itemSlots: [], cash: [...g.cash], collItem: [...g.collItem] }), true);
  const back = saves.loadCashData();
  assert.deepEqual(back.cash, [0, 0, 1, 2, 2]);
  assert.deepEqual(back.collItem, [0, 1, 0, 0]);
  // itemSlots === null preserves the stored it_e (no invented empty bag).
  assert.equal(saves.saveCashPurchase({ itemSlots: [7, 9], cash: [1, 0, 0, 0, 0], collItem: [0, 0, 0, 0] }), true);
  assert.equal(saves.saveCashPurchase({ itemSlots: null, cash: [0, 0, 1, 2, 2], collItem: [0, 1, 0, 0] }), true);
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 9]);
});

test('Item_insertItem: first-empty insert, s8 form, full bag keeps nothing', () => {
  const slots = [7];
  assert.equal(rop3InsertItem(slots, 167), true);
  assert.deepEqual(slots, [7, -89]); // native bag [7, 167]
  assert.equal(rop3InsertItem(slots, 166), true);
  assert.deepEqual(slots, [7, -89, -90]);
  const full = new Array(16).fill(0);
  assert.equal(rop3InsertItem(full, 166), false);
  assert.equal(full.length, 16);
});

test('net adapter: purchase end-to-end (frame -> offline success -> grant -> save)', async () => {
  const published = {};
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  const adapter = createRoP3NetAdapter(
    { publish: (k, v) => { published[k] = v; }, session: {} },
    { saves, storage },
  );
  adapter.mount();
  const frame = adapter.requestPurchase(2);
  assert.equal(frame.kind, 'common-frame');
  await new Promise((r) => setTimeout(r, 10)); // offline answer tick
  assert.equal(published.rop3NetState, '12');
  assert.deepEqual([...adapter.globals.cash], [0, 0, 1, 2, 2]);
  assert.deepEqual(saves.loadCashData().cash, [0, 0, 1, 2, 2]);
  // Rank: nothing played in this browser yet -> empty board, list state.
  adapter.requestRank(0, { playTimeMs: 0, percent: 0, clearCnt: 0 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetState, '3');
  assert.equal(published.rop3NetRank, '0:0');
  // Survey: local answer runs the native success path (state 5).
  adapter.requestCommon(5);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetState, '5');
  assert.equal(adapter.globals.surveyAnswer, 5);
});

test('net adapter purchase: stored bag survives + granted items inserted (native order)', async () => {
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  // Seed a stored bag [7, 9] the way a previous save left it.
  saves.saveCashPurchase({ itemSlots: [7, 9], cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0] });
  const adapter = createRoP3NetAdapter(
    { publish: () => {}, session: {} }, // no netPurchaseBank seam anywhere
    { saves, storage },
  );
  adapter.mount();
  adapter.requestPurchase(2); // native: bag [7,167] + collItem[1]
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 9, 167]);
  assert.deepEqual(saves.loadCashData().cash, [0, 0, 1, 2, 2]);
  // A purchase with no collection grant preserves the bag exactly.
  adapter.requestPurchase(0); // sel 0 grants no item
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 9, 167]);
  // Live bank seam wins and receives the insert (sel 1 -> item 166).
  const live = createRoP3NetAdapter(
    { publish: () => {}, session: { netPurchaseBank: () => ({ itemSlots: [7] }) } },
    { saves, storage },
  );
  live.mount();
  live.requestPurchase(1);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 166]);
});

test('net adapter rank: played submission is recorded once, fresh profile is not', async () => {
  const published = {};
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  const adapter = createRoP3NetAdapter(
    { publish: (k, v) => { published[k] = v; }, session: {} },
    { saves, storage },
  );
  adapter.mount();
  adapter.requestRank(0, { playTimeMs: 3661000, rankTimer: 500, percent: 55, clearCnt: 3, phone: '010' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetRank, '0:1'); // the played entry is on the board
  assert.equal(adapter.globals.records[0].percent, 55);
  adapter.requestRank(0, { playTimeMs: 3661000, rankTimer: 500, percent: 55, clearCnt: 3, phone: '010' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetRank, '0:1'); // identical resubmission: no duplicate
  const fresh = createRoP3NetAdapter(
    { publish: (k, v) => { published[k] = v; }, session: {} },
    { saves, storage: fakeStorage() },
  );
  fresh.mount();
  fresh.requestRank(0, { playTimeMs: 0, percent: 0, clearCnt: 0 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetRank, '0:0'); // fresh profile registers nothing
});
});

// --- tests/rop3-parity-acquire.test.js ---
await __suiteDescribe("rop3-parity-acquire", async () => {
/** Pack-3 (RoP3) acquisition popup native parity — EventMgr_setEvtPopup @0x42014
 * + EventMgr_drawEvtPopup @0x42368 under unicorn (tools/rop-audit/rop3-acquire-cpu.py ->
 * tests/fixtures/rop3-parity-acquire/native-vectors.json), replayed through
 * src/packs/rop3/presentation/render/acquire.js.
 *
 *   A1 the item / character / keyword / profile acquisition popups were never
 *      painted in pack 3 (the popup wait held for an OK over the bare room).
 *      The guest draws: a 30 % black dim, the 2x2 mirrored GUI-0x16 frame at
 *      CY-0x4a, the type icon, a 0x3b352c divider, the outlined name, the
 *      t/T_GM[type+11] line and the blinking down arrow.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-acquire', 'native-vectors.json'), 'utf8'));

test('vectors come from this guest', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), V.source.sha256);
  assert.equal(BIN.readUInt32LE(0x423a0), 0xe3a0e01e, 'mov lr,#0x1e (30 % dim)');
  assert.equal(BIN.readUInt32LE(0x424c8), 0xe281100b, 'add r1,r1,#0xb (t/T_GM[type + 11])');
});

test('A1: the popup draw list equals drawEvtPopup for all four types at 240x400 and 320x480', () => {
  for (const c of V.cases) {
    const [lcdW, lcdH] = c.lcd;
    const plan = describeRoP3AcquireDraw({ type: c.type, arg: c.arg, item: c.item, lcdW, lcdH });
    const native = c.calls.filter((k) => k[0] !== 'outline').map((k) => (k[0] === 'gmEffect' ? ['gmEffect', k[1], k[2], k[3], k[4], k[5]] : k));
    assert.deepEqual(plan.calls, native, `type ${c.type} @${lcdW}x${lcdH}`);
    const outlines = c.calls.filter((k) => k[0] === 'outline').map((k) => [k[1], k[2], k[4]]);
    assert.deepEqual(plan.texts.filter((x) => x.kind === 'outline').map((x) => [x.x, x.y, x.outline]), outlines, `type ${c.type} name placement`);
    assert.ok(c.textPixels > 0, 'the message line draws');
    const msg = plan.texts.find((x) => x.kind === 'text');
    assert.deepEqual([msg.x, msg.y, msg.rgb], [(lcdW >> 1) - 0xd, (lcdH >> 1) - 0x4a + 0x21, ROP3_ACQUIRE.textRgb]);
  }
});

test('outline text (HF_DrawTextOutlineH2 via ItemData_DrawOutlineTextAnchor) is pixel-final identical', async (t) => {
  const GL = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
  if (!fs.existsSync(GL)) return t.skip('font-glyphs.json not staged');
  const { createBitmapFont } = await import("../../../src/platform/classic/font.js");
  const { rop3Cells, rop3DrawWalk, rop3DrawOutlineGlyphs } = await import("../../../src/packs/rop3/presentation/render/textbox.js");
  const font = createBitmapFont(JSON.parse(fs.readFileSync(GL, 'utf8')));
  assert.ok(V.outline.length >= 10);
  for (const o of V.outline) {
    const fin = new Map();
    const ctx = {
      fillStyle: '',
      fillRect(x, y, w = 1, h = 1) {
        const c = this.fillStyle.slice(1);
        for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) fin.set(`${x + dx},${y + dy}`, c);
      },
    };
    // HF_DrawItemTextOutlineH2 @0x6628c clears _applyColorChange: escapes draw as glyphs
    const w = rop3DrawWalk(rop3Cells(o.text), { x: o.x, y: o.y, width: 240, anchor: o.anchor, pauseSkip: 0x7f, baseColor: '#ffffff', colorEscapes: false });
    rop3DrawOutlineGlyphs(ctx, font, w.glyphs, '#36342c');
    const keys = [...fin.keys()].map((k) => k.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const h = crypto.createHash('sha1').update(keys.map(([x, y]) => `${x},${y},${fin.get(`${x},${y}`)}`).join(';')).digest('hex');
    assert.equal(h, o.sha1, `${o.text} anchor ${o.anchor}`);
  }
});

test('op57 text popup: the draw list equals setTextPopup + drawText mode 4 for every corpus pair at 240x400 and 320x480', async () => {
  const { describeRoP3TextPopupDraw } = await import("../../../src/packs/rop3/presentation/render/acquire.js");
  assert.ok(V.textPopup.length >= 60);
  for (const c of V.textPopup) {
    const [lcdW, lcdH] = c.lcd;
    const plan = describeRoP3TextPopupDraw({ lcdW, lcdH, title: c.title, body: c.body });
    const native = c.calls.map((k) => (k[0] === 'gmEffect' ? ['gmEffect', k[1], k[2], k[3], k[4], k[5]] : k));
    assert.deepEqual(plan.calls, native, `${c.lcd} ${c.title}/${c.body}`);
    assert.ok(c.pixels > 0);
  }
});

test('op57 text popup: title + body (HF_DrawItemTextOutlineH2, centred, outline 0x3b352c) are framebuffer-identical', async (t) => {
  const GL = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
  if (!fs.existsSync(GL)) return t.skip('font-glyphs.json not staged');
  const { createBitmapFont } = await import("../../../src/platform/classic/font.js");
  const { rop3Cells, rop3DrawWalk, rop3DrawOutlineGlyphs } = await import("../../../src/packs/rop3/presentation/render/textbox.js");
  const { describeRoP3TextPopupDraw } = await import("../../../src/packs/rop3/presentation/render/acquire.js");
  const { rop3Css565 } = await import("../../../src/packs/rop3/presentation/render/prim565.js");
  const font = createBitmapFont(JSON.parse(fs.readFileSync(GL, 'utf8')));
  const w565 = (css) => { const v = parseInt(css.slice(1), 16); return (((v >> 16) >> 3) << 11) | ((((v >> 8) & 0xff) >> 2) << 5) | ((v & 0xff) >> 3); };
  let n = 0;
  for (const c of V.textPopupFb) {
    const fb = new Map();
    const ctx = {
      fillStyle: '',
      fillRect(x, y, w = 1, h = 1) {
        const v = w565(this.fillStyle);
        for (let dy = 0; dy < h; dy += 1) {
          const py = y + dy;
          if (py < 0 || py >= 400) continue;
          for (let dx = 0; dx < w; dx += 1) {
            const px = x + dx;
            if (px >= 0 && px < 240) fb.set(py * 240 + px, v);
          }
        }
      },
    };
    const plan = describeRoP3TextPopupDraw({ lcdW: 240, lcdH: 400, title: c.title, body: c.body });
    for (const tx of plan.texts) {
      const hex = (v) => `#${v.toString(16).padStart(6, '0')}`;
      const w = rop3DrawWalk(rop3Cells(tx.text), { x: tx.x, y: tx.y, width: tx.width, anchor: tx.anchor, pauseSkip: 0x7f, baseColor: rop3Css565(hex(tx.rgb)), colorEscapes: false });
      rop3DrawOutlineGlyphs(ctx, font, w.glyphs, rop3Css565(hex(tx.outline)), rop3Css565);
    }
    const keys = [...fb.keys()].sort((a, b) => a - b);
    const h = crypto.createHash('sha1').update(keys.map((k) => `${k % 240},${Math.trunc(k / 240)},${fb.get(k).toString(16).padStart(4, '0')}`).join(';')).digest('hex');
    assert.equal(keys.length, c.pixels, `${c.title}/${c.body} pixel count`);
    assert.equal(h, c.sha1, `${c.title}/${c.body}`);
    n += 1;
  }
  assert.ok(n >= 30);
});

test('battle line: HF_DrawItemTextOutlineH2ForPanicR (outline 0x111111, 0xc7c1b8) over every op44/45 string is framebuffer-identical', async (t) => {
  const GL = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
  if (!fs.existsSync(GL)) return t.skip('font-glyphs.json not staged');
  const { createBitmapFont } = await import("../../../src/platform/classic/font.js");
  const { rop3Cells, rop3DrawWalk, rop3DrawOutlineGlyphs, rop3SpanPanic } = await import("../../../src/packs/rop3/presentation/render/textbox.js");
  const { rop3Css565 } = await import("../../../src/packs/rop3/presentation/render/prim565.js");
  const font = createBitmapFont(JSON.parse(fs.readFileSync(GL, 'utf8')));
  const w565 = (css) => { const v = parseInt(css.slice(1), 16); return (((v >> 16) >> 3) << 11) | ((((v >> 8) & 0xff) >> 2) << 5) | ((v & 0xff) >> 3); };
  assert.ok(V.battleTextFb.length >= 130);
  for (const c of V.battleTextFb) {
    const cells = rop3Cells(c.text);
    assert.equal(rop3SpanPanic(cells, 0, c.width, c.lines), c.end, `${c.text} page span`);
    const fb = new Map();
    const ctx = {
      fillStyle: '',
      fillRect(x, y, w = 1, h = 1) {
        const v = w565(this.fillStyle);
        for (let dy = 0; dy < h; dy += 1) {
          const py = y + dy;
          if (py < 0 || py >= 400) continue;
          for (let dx = 0; dx < w; dx += 1) {
            const px = x + dx;
            if (px >= 0 && px < 240) fb.set(py * 240 + px, v);
          }
        }
      },
    };
    // the ForPanicR walk keeps the t/CTT colour escapes live (unlike HF_DrawItemTextOutlineH2)
    const w = rop3DrawWalk(cells, { start: 0, end: c.end, x: 30, y: 202, width: c.width, anchor: 0, pauseSkip: 0x7f, baseColor: rop3Css565('#c7c1b8'), colorEscapes: true });
    rop3DrawOutlineGlyphs(ctx, font, w.glyphs, rop3Css565('#111111'), rop3Css565);
    const keys = [...fb.keys()].sort((a, b) => a - b);
    const h = crypto.createHash('sha1').update(keys.map((k) => `${k % 240},${Math.trunc(k / 240)},${fb.get(k).toString(16).padStart(4, '0')}`).join(';')).digest('hex');
    assert.equal(keys.length, c.pixels, `${c.text} pixel count`);
    assert.equal(h, c.sha1, c.text);
  }
});
});
