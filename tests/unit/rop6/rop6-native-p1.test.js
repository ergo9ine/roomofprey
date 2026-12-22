// Consolidated unit suite (3 source files): tests/unit/rop6/rop6-native-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP6AudioController, rop6LinkedUiSounds } from '../../../src/packs/rop6/core/audio.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6Minigame, roP6MinigameSpec } from '../../../src/packs/rop6/core/minigames/minigame.js';
import { createRoP6ScratchRaster, ROP6_SCRATCH_COMPLETE_AT, ROP6_SCRATCH_ORIGIN, ROP6_SCRATCH_STEP, ROP6_SCRATCH_TILES, roP6ScratchDabAlpha, roP6ScratchDabPoints } from '../../../src/packs/rop6/core/minigames/scratch.js';
import { createRoP6Net } from '../../../src/packs/rop6/core/net.js';
import { createRoP6OfflineServer } from '../../../src/packs/rop6/core/offline-server.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { ROP6_FRAME_PERIOD_MS } from '../../../src/packs/rop6/core/stepper.js';
import { getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../../../src/packs/rop6/core/vm.js';
import { planRoP6Backlog } from '../../../src/packs/rop6/render/backlog-paint.js';
import { planRoP6CostumePaint } from '../../../src/packs/rop6/render/costume-paint.js';
import { parseRoP6CostumeCatalog, roP6CostumeCensus, roP6CostumeRows } from '../../../src/packs/rop6/render/costume.js';
import { createRoP6CoverLane, ROP6_COVER_COVERED } from '../../../src/packs/rop6/render/cover.js';
import { fanFadeRate, fanSetAction, freshRoP6Fan, stepRoP6FadeChange, stepRoP6FadeHide, stepRoP6FadeShow, stepRoP6FanCut } from '../../../src/packs/rop6/render/field-animation.js';
import { parseRoP6Field, parseRoP6SlmIndex } from '../../../src/packs/rop6/render/field.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { roP6SpriteSlots7 } from '../../../src/packs/rop6/render/spritestate.js';
import { ROP6_KEYPAD_CHAR_IDS, ROP6_MORSE_SET } from '../../../src/packs/rop6/render/inplay-art.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { ROP6_BACKLOG_COLOR_OTHER } from '../../../src/packs/rop6/ui/backlog.js';
import { ROP6_KEYPAD_CELL_JOIN, ROP6_KEYPAD_EXTRA_JOIN, ROP6_TALENT_MEMBERS, ROP6_TALENT_PAIR, ROP6_TALENT_STATE_SHOW, roP6KeypadCellKey, rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { createRoP6CostumeStore, mountRoP6CostumeScreen, ROP6_COS, ROP6_COS_ROLES, ROP6_COSTUME_FORM, roP6CostumeViewProbe, roP6CosUiState } from '../../../src/packs/rop6/ui/costume.js';
import { placeRoP6ChoiceRows, ROP6_CHOICE_ART, ROP6_SELECT_THREE_FORM, ROP6_SELECT_TWO_FORM, ROP6_TALK_ADVANCE_OFFSET, ROP6_TALK_FORM, roP6ChoiceModel, roP6ChoiceRows, roP6DialogueSurface, roP6HitChoice, roP6TalkAdvanceTarget, roP6TalkLayout, stripRoP6TagBytes } from '../../../src/packs/rop6/ui/dialogue.js';
import { rop6UiError } from '../../../src/packs/rop6/ui/errors.js';
import { parseRoP6Forms, rop6FormMapCensus } from '../../../src/packs/rop6/ui/forms.js';
import { createRoP6InGameMenu, mountRoP6MenuScreen, mountRoP6OptionScreen, ROP6_INGAME_SUBMENUS, ROP6_INGAMEMENU_ANIM_TICKS, ROP6_INGAMEMENU_CHILD_JOIN, ROP6_INGAMEMENU_CHROME_BLOBS, ROP6_INGAMEMENU_CLOSE, ROP6_INGAMEMENU_CREATE_SITES, ROP6_INGAMEMENU_DEVICE, ROP6_INGAMEMENU_LINKS, ROP6_INGAMEMENU_MODE_SHOW, ROP6_INGAMEMENU_SLOT0_NONE, ROP6_INGAMEMENU_SPRITE_BLOBS, ROP6_INGAMEMENU_STEADY, ROP6_MENU_REACH, roP6InGameMenuCloseApply, roP6InGameMenuOpenMode, roP6InGameMenuRows, roP6MenuReachCensus, roP6SummaryMainMenuGate } from '../../../src/packs/rop6/ui/menus.js';
import { createRoP6PopupHost, mountRoP6BacklogOverlay, mountRoP6BannerSurface, mountRoP6CommonSurface, mountRoP6EpisodeScreen, mountRoP6EventPopupRoute, mountRoP6ItemPopSurface, mountRoP6MainMenuScreen, mountRoP6NarrSurface, mountRoP6OnlySkipSurface, mountRoP6Screen, mountRoP6SummaryStandalone, mountRoP6TalkCells, openRoP6Seam, ROP6_EP_CLOSE, ROP6_EPI_STATE, ROP6_EPISODE_ENTRY_RECTS, ROP6_EPISODE_FORM, ROP6_EPISODE_GOAL_EPI_AT, ROP6_EPISODE_GOAL_FIRST_SCRIPT_AT, ROP6_EPISODE_GOAL_LABEL_AT, ROP6_EPISODE_GOAL_ORDINAL_AT, ROP6_EPISODE_GOAL_RECORD_SIZE, ROP6_EPISODE_GOAL_SET, ROP6_EPISODE_GOAL_TYPE_AT, ROP6_EPISODE_MENU_STATE, ROP6_EPISODE_RECORD_SIZE, ROP6_EPISODE_SET, ROP6_EPISODESTART_CONTRACT, ROP6_MAINMENU_CONTINUE_CELL, ROP6_MAINMENU_FORM, ROP6_MINIGAME_OP_FORM, ROP6_MISSION_LIST, ROP6_POPUP_ORIGIN_POLICY, ROP6_QTE_KINDS, ROP6_SCRIPT_SURFACE_OPS, ROP6_SEAM_SCREENS, ROP6_TALENT_FINGER_ROUTE, rop6AbsoluteRects, rop6EpCloseHit, roP6EpisodeCompletion, rop6EpisodeEntryHit, roP6EpisodeRowsModel, roP6EpisodeStartApply, roP6EpisodeStartFromRow, rop6FindTapPointFor, rop6MinigameFormForOp, rop6MissionRowRect, rop6MissionScroll, rop6MissionTwinRect, rop6OpenableSeams, roP6QteSurface, rop6ScreenControls, roP6ScreenRateRoute, roP6ScriptSurfaceForOp, rop6ShownIdWord, roP6TalentSurface } from '../../../src/packs/rop6/ui/screens.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

// --- tests/rop6-fan.test.js ---
await __suiteDescribe("rop6-fan", async () => {
/** P6-FAN unit proofs (pack 6, 회색도시 2): THE FIELD MOVES LIKE THE DEVICE.
 *
 *  The animator is a pure function of (action table, tick): per-object cut
 *  animation + timed fades in guest ticks (paint never advances). Every tick
 *  count below is a THEATER vaddr behavior (`libmyst2.theater.5579f076.arm32`),
 *  proven under the unicorn emulator (`D:/p6-brief/tmp-FAN/fan-emu.py`, FAN1
 *  §2.5) and carried by `src/render/rop6/fan.js`. Record:
 *  `.analysis/rop6/audit/FAN1-field-motion.md`.
 *   - Cut: a cut of duration d paints on d+1 drawn frames; the list wraps to 0
 *     with endFlag = 1 unconditionally (`NextCut @0x24dc44`, MATCH 130/130 on
 *     real set-106 bytes); the in-flight second sprite advances too
 *     (advance = 1 `@0x203da2`).
 *   - SetActionIndex `@0x24db94`: the index stores always; same/negative only
 *     clears endFlag (cut/tick preserved); any other index resets.
 *   - Fades step once per script tick (`ProcEvent_ChangeObjMotion @0x204ec8`),
 *     rate = 100.0f/(float)a in f32 (`Math.fround` or a=3/a=6 swap one tick
 *     early): Hide finishes on Proc #1 (instant), Show takes a calls, Change
 *     from alpha 100 takes a calls except a=3/a=6 (a+1, the out-leg's
 *     +7.62939453125e-06 residue).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ASSETS6 = path.join(HERE, '..', 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } };
};

// A cut of duration d paints on d+1 drawn frames: durations [1, 0] paint
// cut 0 twice, cut 1 once, then wrap (the NextCut @0x24dcd4 tick path).
const DATA_1_0 = { cuts: [{ duration: 1 }, { duration: 0 }], cutCount: 2 };

test('fan cut: duration d paints d+1 frames, then the list wraps to 0 with endFlag = 1 (NextCut @0x24dc44)', () => {
  const fan = freshRoP6Fan(0);
  stepRoP6FanCut(fan, DATA_1_0); // tick 1 <= 1: hold cut 0
  assert.equal(fan.cut, 0);
  assert.equal(fan.tick, 1);
  assert.equal(fan.end, 0);
  stepRoP6FanCut(fan, DATA_1_0); // tick 2 > 1: advance to cut 1
  assert.equal(fan.cut, 1);
  assert.equal(fan.tick, 0);
  assert.equal(fan.end, 0);
  stepRoP6FanCut(fan, DATA_1_0); // tick 1 > 0: advance past the end -> wrap
  assert.equal(fan.cut, 0);
  assert.equal(fan.tick, 0);
  assert.equal(fan.end, 1);
  stepRoP6FanCut(fan, DATA_1_0); // the wrap is unconditional (the loop byte only clears endFlag): cut 0 paints again
  assert.equal(fan.cut, 0);
  assert.equal(fan.tick, 1);
  assert.equal(fan.end, 1);
});

test('fan cut: a missing set / out-of-range data leaves the state untouched (the device guards return 1)', () => {
  const fan = freshRoP6Fan(3);
  fan.cut = 2;
  fan.tick = 4;
  stepRoP6FanCut(fan, null);
  assert.deepEqual([fan.cut, fan.tick, fan.end], [2, 4, 0]);
  stepRoP6FanCut(fan, { cuts: [], cutCount: 0 });
  assert.deepEqual([fan.cut, fan.tick, fan.end], [2, 4, 0]);
});

test('fan cut: the in-flight second sprite advances with the main one (advance = 1 @0x203da2)', () => {
  const fan = freshRoP6Fan(0);
  fan.second = { motion: 1, cut: 0, tick: 0, end: 0, alpha: 0, loop: 0 };
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0);
  assert.equal(fan.cut, 0);
  assert.equal(fan.second.cut, 0);
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0);
  assert.equal(fan.cut, 1);
  assert.equal(fan.second.cut, 1);
});

test('fan set: the same index only clears endFlag (cut/tick preserved @0x24dbba); a new index resets', () => {
  const fan = freshRoP6Fan(2);
  fan.cut = 3;
  fan.tick = 7;
  fan.end = 1;
  fanSetAction(fan, 2);
  assert.deepEqual([fan.motion, fan.cut, fan.tick, fan.end], [2, 3, 7, 0]);
  fanSetAction(fan, 5);
  assert.deepEqual([fan.motion, fan.cut, fan.tick, fan.end], [5, 0, 0, 0]);
});

test('fan cut: the arming-tick hold is selective — {main} holds the main only, {second} the second only', () => {
  const fan = freshRoP6Fan(0);
  fan.second = { motion: 1, cut: 0, tick: 0, end: 0, alpha: 0, loop: 0 };
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0, { main: true, second: false }); // a SetActionIndex reset: the main holds, the second runs
  assert.deepEqual([fan.cut, fan.tick], [0, 0]);
  assert.deepEqual([fan.second.cut, fan.second.tick], [0, 1]);
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0, { main: false, second: true }); // a kind-2 arm: the main runs, the fresh second holds
  assert.deepEqual([fan.cut, fan.tick], [0, 1]);
  assert.deepEqual([fan.second.cut, fan.second.tick], [0, 1]);
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0, null); // any other arm advances both, like the device's draw-then-advance
  assert.deepEqual([fan.cut, fan.tick], [1, 0]);
  assert.deepEqual([fan.second.cut, fan.second.tick], [1, 0]);
});

test('fan set: a negative / out-of-range index still stores, clearing endFlag only (@0x24db94)', () => {
  const fan = freshRoP6Fan(2);
  fan.cut = 3;
  fan.tick = 7;
  fanSetAction(fan, -1);
  assert.deepEqual([fan.motion, fan.cut, fan.tick, fan.end], [-1, 3, 7, 0]);
});

test('fan rate: 100.0f/(float)a in f32 (the port stepper MUST use f32, FAN1 §2.5)', () => {
  assert.equal(fanFadeRate(5), 20);
  assert.equal(fanFadeRate(6), Math.fround(100 / 6));
  assert.equal(fanFadeRate(3), Math.fround(100 / 3));
});

test('fan hide: kind 0 with a > 1 hides INSTANTLY on Proc #1 (__ProcChangeAction_Hide @0x203758)', () => {
  withStrictOriginalPolicy(() => {
    const r = stepRoP6FadeHide({ out: 0, rate: fanFadeRate(10) }); // [st+4] starts 0.0: 1 shipped site 45055[6] uid 5 a=10
    assert.deepEqual(r, { done: true, alpha: 0, show: 0 });
  });
});

test('fan show: kind 1 takes a Proc calls, final alpha 100 (ships ZERO timed sites)', () => {
  const run = (a) => {
    const fade = { out: 0, rate: fanFadeRate(a) }; // ChangeMotion kind 1: [st+4] = 0.0 @0x203c80
    const alphas = [];
    for (let i = 0; i < a; i += 1) alphas.push(stepRoP6FadeShow(fade));
    return alphas;
  };
  assert.deepEqual(run(5).map((r) => r.alpha), [20, 40, 60, 80, 100]);
  assert.equal(run(5)[4].done, true);
  assert.equal(run(5)[3].done, false);
  assert.deepEqual(run(3).map((r) => [r.alpha, r.done]), [[33, false], [67, false], [100, true]]);
});

test('fan change: kind 2 cross-ramps and swaps on Proc #a (a=2/4/5/10/20 exact)', () => {
  const run = (a, start = 100) => {
    const fade = { out: start, inn: 0, rate: fanFadeRate(a) }; // [st+4] = current main alpha @0x203c22
    const seq = [];
    for (let i = 0; i < a; i += 1) seq.push(stepRoP6FadeChange(fade));
    return seq;
  };
  assert.deepEqual(run(5).map((r) => [r.alpha, r.alpha2, r.done]), [
    [80, 20, false], [60, 40, false], [40, 60, false], [20, 80, false], [0, 100, true],
  ]);
  assert.deepEqual(run(2).map((r) => [r.alpha, r.alpha2, r.done]), [[50, 50, false], [0, 100, true]]);
  assert.deepEqual(run(4).map((r) => [r.alpha, r.alpha2, r.done]), [
    [75, 25, false], [50, 50, false], [25, 75, false], [0, 100, true],
  ]);
  const r10 = run(10);
  assert.equal(r10.filter((r) => !r.done).length, 9);
  assert.deepEqual([r10[0].alpha, r10[0].alpha2, r10[9].done], [90, 10, true]);
  assert.equal(run(20)[19].done, true);
  assert.equal(run(20)[18].done, false);
});

test('fan change: a=3/a=6 swap one tick LATE (the out-leg f32 residue +7.62939453125e-06)', () => {
  const run = (a) => {
    const fade = { out: 100, inn: 0, rate: fanFadeRate(a) };
    const seq = [];
    for (let i = 0; i < a + 1; i += 1) seq.push(stepRoP6FadeChange(fade));
    return seq;
  };
  assert.deepEqual(run(3).map((r) => [r.alpha, r.alpha2, r.done]), [
    [67, 33, false], [33, 67, false], [0, 100, false], [0, 100, true],
  ]);
  assert.deepEqual(run(6).map((r) => [r.alpha, r.alpha2, r.done]), [
    [83, 17, false], [67, 33, false], [50, 50, false], [33, 67, false], [17, 83, false],
    [0, 100, false], [0, 100, true],
  ]);
});

test('fan change: re-armed at alpha 40 (a=5) the in-leg dominates: still 5 Procs', () => {
  const fade = { out: 40, inn: 0, rate: fanFadeRate(5) };
  const seq = [];
  for (let i = 0; i < 5; i += 1) seq.push(stepRoP6FadeChange(fade));
  assert.deepEqual(seq.map((r) => [r.alpha, r.alpha2, r.done]), [
    [20, 20, false], [0, 40, false], [0, 60, false], [0, 80, false], [0, 100, true],
  ]);
});

test('fan nudge: Update_N MoveField lands on tick N+1 (Draw_N shows pre-Update; -11 total)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadFieldBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin'))), 1);
  loop.fieldPan(100, 0); // map 1 is 1536 wide ([0,256]): the -x wipe runs unclamped
  assert.equal(loop.fieldView().cam.x, 100);
  loop.startBlock(2007); // CoverIn sub 2 speed 10, then CoverOut (the front-story wipe pair)
  const seen = [];
  for (let i = 0; i < 120; i += 1) {
    const r = loop.tick();
    const cv = loop.coverView();
    seen.push({ waits: r.waits || [], seg: cv.seg ? { ...cv.seg } : null, camx: loop.fieldView().cam.x });
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status !== 'busy' && r.status !== 'running') break;
    if (cv.seg && cv.seg.id === 1 && cv.seg.f >= 5) break;
  }
  const t0 = seen.findIndex((e) => e.seg && e.seg.id === 1 && e.seg.f === 0);
  assert.ok(t0 > 0, 'the wipe arms (seg 1:2/10 f0 sampled)');
  assert.equal(seen[t0].camx, 100, 'the Draw_0 tick shows the pre-Update cam (nudge_0 stages, invisible)');
  assert.deepEqual(seen.slice(t0 + 1, t0 + 6).map((e) => e.camx), [99, 97, 94, 89, 89],
    'ticks f1..f5: the staged -1/-2/-3/-5 land one tick late, then silence (-11 total @0x19d83a-@0x19d8aa)');
});

test('fan cover: saveLevel is -1 idle / 0 busy; coverd rests at sub 20 (PlayEffect_Coverd @0x1a68dc)', () => {
  const lane = createRoP6CoverLane();
  assert.equal(lane.saveLevel(), -1, 'idle: save[0] = 0xff (GetEffectSaveData @0x1a64b8)');
  assert.equal(lane.snapshot(), null, 'idle: no snapshot to carry');
  assert.equal(lane.coverd(0), true, 'idle: Coverd news a cover at rest, return 1 (@0x1a6900-@0x1a6904)');
  assert.equal(lane.saveLevel(), 0, 'busy: save[0] = the level');
  assert.equal(lane.step().sub, ROP6_COVER_COVERED, 'Init(sub=0x14=20, speed=0): the next frame is fully covered');
  assert.equal(lane.view().sub, ROP6_COVER_COVERED, 'the rest state paints sub 20');
  assert.equal(lane.coverd(0), false, 'an active cover -> no-op, return 0 (@0x1a68ec)');
  assert.equal(lane.view().sub, ROP6_COVER_COVERED, 'the no-op touches nothing');
});

test('fan cover: a mid-wipe snapshot restores exactly and runs on identically (the PORT extension, FAN1 §2.4)', () => {
  const a = createRoP6CoverLane();
  a.push(167, 2, 10);
  a.step();
  a.step();
  a.step();
  const snap = a.snapshot();
  assert.ok(snap && snap.active && snap.active.sub === 2, 'mid-wipe: a live sub-2 snapshot');
  const b = createRoP6CoverLane();
  assert.equal(b.restore(snap), true, 'a well-formed snapshot restores');
  for (let i = 0; i < 6; i += 1) {
    const va = a.step();
    const vb = b.step();
    assert.deepEqual([vb.sub, vb.kind, vb.ops.length], [va.sub, va.kind, va.ops.length], `step ${i}: the restored lane runs on identically`);
  }
  assert.equal(b.restore(null), false, 'null restores nothing');
  assert.equal(b.restore({ active: { sub: 99, speed: 1, cnt: 0, a: { x: 0, y: 0, vx: 0, vy: 0 }, b: { x: 0, y: 0, vx: 0, vy: 0 } }, queue: [], seg: null }), false, 'a bad sub restores nothing');
  assert.equal(b.restore({ active: null, queue: [{ op: 167, a: 'x', speed: 1 }], seg: null }), false, 'a bad queue entry restores nothing');
});

test('fan first window: a ShowField moment paints cut 0 exactly durs[0]+1 frames (31 for map-21 uid 17), never 32 (K-FAN21)', async () => {
  // THEATER (blob bytes): ShowField creates the objects, then the frame's Draw
  // paints cut [spr+6] and NextCut advances (advance = 1 @0x203d66/@0x203da2,
  // NextCut iff advance != 0 @0x24de50, hold iff duration >= ++tick
  // @0x24dcae-@0x24dcb0) — no leg exempts the first Draw, so the first window
  // holds durs[0]+1 like every window. The port used to paint (0,0) twice on a
  // mid-tick swap (the swap tick's record-default cut 0 + the next tick's
  // fresh fan (0,0): 32 = 1 record + 31 fan); the swap now seeds fresh clocks
  // whose next fanTick performs the swap tick's deferred NextCut.
  const slmIds = Array.from(parseRoP6SlmIndex(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')))).ids);
  const recordBytes = (map) => {
    const f = slmIds.indexOf(map);
    assert.ok(f >= 0, `map ${map} is in slm.png/0.bin`);
    return new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${f}.bin`)));
  };
  const rec21 = parseRoP6Field(recordBytes(21), 21);
  const child = rec21.children.find((c) => c.uid === 17);
  assert.ok(child && child.type === 3, 'map 21 uid 17 is a sprite child');
  const sprites = new Map();
  const ensureSet = (setNo) => {
    if (!sprites.has(setNo)) {
      sprites.set(setNo, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${setNo}.bin`))), setNo));
    }
    return sprites.get(setNo);
  };
  const durs = ensureSet(child.setNo).spriteDatas[child.motion].cuts.map((c) => c.duration);
  assert.deepEqual(durs, [30, 2, 1, 0, 1, 2, 50, 0, 0, 0, 100, 10], 'uid 17 durations are the staged bytes');
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites, artReady: () => true });
  for (const m of [0, 1, 4, 9, 21]) {
    loop.preloadFieldBytes(recordBytes(m), m);
    for (const c of parseRoP6Field(recordBytes(m), m).children) if (c.type === 3 && Number.isInteger(c.setNo)) ensureSet(c.setNo);
  }
  loop.startEpisode({ epiNum: 0, goalIdx: -1 }); // entry-new (the browser twin arms goal -1)
  loop.mapFirstScript(); // fireStart (RunMapFirstScript @0x177a28)
  const cuts = [];
  for (let i = 0; i < 3000 && cuts.length < 45; i += 1) {
    const r = loop.tick();
    const hf = loop.holdField();
    if (hf && Number.isInteger(hf.map)) {
      loop.preloadFieldBytes(recordBytes(hf.map), hf.map);
      for (const c of parseRoP6Field(recordBytes(hf.map), hf.map).children) if (c.type === 3 && Number.isInteger(c.setNo)) ensureSet(c.setNo);
    }
    const fs = loop.fieldState();
    if (fs.loaded && fs.fieldNo === 21) {
      const op = loop.sceneView().fieldOps.find((o) => o && o.uid === 17);
      assert.ok(op, `uid 17 paints on map 21 (frame ${loop.frame})`);
      cuts.push(op.cut);
    }
    const waits = r.waits || [];
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'seam' || r.status === 'refused') break;
  }
  assert.ok(cuts.length >= 40, `uid 17 sampled on >= 40 frames (${cuts.length})`);
  const firstRun = cuts.findIndex((c) => c !== 0);
  assert.equal(firstRun, durs[0] + 1, `the first cut-0 window holds exactly ${durs[0] + 1} frames (got ${firstRun})`);
  assert.deepEqual(cuts.slice(firstRun, firstRun + durs[1] + 1), new Array(durs[1] + 1).fill(1), 'cut 1 holds exactly durs[1]+1 frames');
});

test('fan first window: a directly applied field paints cut 0 exactly durs[0]+1 frames (loadFieldBytes, K-FAN21)', async () => {
  const slmIds = Array.from(parseRoP6SlmIndex(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')))).ids);
  const f = slmIds.indexOf(21);
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const sprites = new Map();
  sprites.set(431, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', '1_431.bin'))), 431));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites, artReady: () => true });
  assert.equal(loop.loadFieldBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${f}.bin`))), 21).loaded, true);
  const cuts = [];
  for (let i = 0; i < 40; i += 1) {
    loop.tick();
    cuts.push(loop.sceneView().fieldOps.find((o) => o && o.uid === 17).cut);
  }
  assert.equal(cuts.findIndex((c) => c !== 0), 31, `the direct path holds cut 0 exactly 31 frames (got ${cuts.findIndex((c) => c !== 0)})`);
});

test('fan cover: saveManual carries cover/coverSnap and loadManual restores the rest (SetEffect_bySaveData @0x1a6ba4)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2009);
  for (let i = 0; i < 60; i += 1) { const r = loop.tick(); if ((r.waits || []).includes('text')) break; }
  assert.ok(loop.saveManual({ netOk: true }).saved, 'an idle save lands');
  const idle = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const ri = idle.loadManual({ confirm: true });
  assert.equal(ri.position.cover, -1, 'idle: save[0] = -1 (0xff), no snapshot');
  assert.equal(ri.position.coverSnap, null, 'idle: no snapshot carried');
  assert.equal(idle.coverView().sub, null, 'idle: nothing restores, the lane stays idle');
  assert.equal(loop.restoreCoverSnap({ cover: 0 }), true, 'a bare level >= 0 coverds (save[0]s8 >= 0 -> PlayEffect_Coverd @0x1a6ba8)');
  loop.tick(); // the lane steps inside the tick; the parked text wait holds the script
  assert.equal(loop.coverView().sub, ROP6_COVER_COVERED, 'the rest state is sub 20, fully covered, no animation');
  assert.ok(loop.saveManual({ netOk: true }).saved, 'a covered save lands');
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const r2 = loop2.loadManual({ confirm: true });
  assert.equal(r2.position.cover, 0, 'the level rides the envelope PORT-CARRIED (native offsets unshifted)');
  assert.equal(loop2.coverView().sub, ROP6_COVER_COVERED, 'Continue lands behind the restored cover, not behind black');
  assert.equal(loop2.restoreCoverSnap({ cover: -1 }), false, '-1 restores nothing');
  assert.equal(loop2.restoreCoverSnap(null), false, 'null restores nothing, never throws');
});
});

// --- tests/rop6-scratch.test.js ---
await __suiteDescribe("rop6-scratch", async () => {
// P6-C24: the scratch raster (src/render/rop6/scratch.js) against the native
// MiniGame_Scratch::__ProcImageScratch @T 0x1f92d8 + __Update @T 0x1f97b0
// (THEATER ELF, re-read for this batch; pools 25/255/10/100 @0x1f9624-30,
// 17.5 @0x1f9aa4, 80.0 @0x1f9aac, 0.5 @0x1f9ab0).

const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
const A6 = path.join(ROOT, 'public', 'assets6');

test('shipped FG tiles are the two staged 100x300 set-32 images at x 0/448', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  assert.equal(ROP6_SCRATCH_TILES.length, 2);
  for (const [i, img] of [2, 3].entries()) {
    const im = await assets.loadImage(32, img);
    assert.equal(im.w, 100, `img${img} w`);
    assert.equal(im.h, 300, `img${img} h`);
    assert.equal(ROP6_SCRATCH_TILES[i].w, im.w);
    assert.equal(ROP6_SCRATCH_TILES[i].h, im.h);
  }
  assert.deepEqual(ROP6_SCRATCH_TILES.map((t) => [t.x, t.y]), [[0, 0], [448, 0]]);
  assert.equal(ROP6_SCRATCH_STEP, 17.5); // pool @0x1f9aa4
  assert.equal(ROP6_SCRATCH_COMPLETE_AT, 80); // pool @0x1f9aac, bge @0x1f98fa
});

test('dab alpha: integer disk d2<=1224, inner d2<=624 full, ring trunc((35-dist)*255/10)', () => {
  // native: cmp #0x4c8/bgt @0x1f957a-7e; cmp #0x270/mov #0xff/ble @0x1f9580-88;
  // ring vsub/vmul/vdiv/vcvt.s32 @0x1f95a8-b8, min(.,255) @0x1f95c2-c8.
  assert.equal(roP6ScratchDabAlpha(0, 0), 255);
  assert.equal(roP6ScratchDabAlpha(24, 0), 255); // d2=576 <= 624
  assert.equal(roP6ScratchDabAlpha(24, 7), 255); // d2=625 ring, dist=25 -> trunc(10*25.5)=255
  assert.equal(roP6ScratchDabAlpha(25, 0), 255); // dist=25 ring -> 255
  assert.equal(roP6ScratchDabAlpha(26, 0), 229); // trunc(9*25.5)=trunc(229.5)
  assert.equal(roP6ScratchDabAlpha(30, 0), 127); // trunc(5*25.5)=trunc(127.5)
  assert.equal(roP6ScratchDabAlpha(24, 8), 247); // d2=640, dist=25.298.. -> trunc(247.39..)
  assert.equal(roP6ScratchDabAlpha(34, 0), 25); // trunc(1*25.5)
  assert.equal(roP6ScratchDabAlpha(34, 7), 7); // d2=1205, dist=34.7128.. -> trunc(7.32..)
  assert.equal(roP6ScratchDabAlpha(35, 0), 0); // d2=1225 > 1224
  assert.equal(roP6ScratchDabAlpha(0, 35), 0);
  assert.equal(roP6ScratchDabAlpha(25, 25), 0); // d2=1250 > 1224
  assert.equal(roP6ScratchDabAlpha(24, 24), 27); // d2=1152, dist=33.941.. -> trunc(27.0..)
});

test('subdivision: D>17.5 -> N=trunc(D/17.5) interpolated (+0.5 trunc) + endpoint; else endpoint only', () => {
  // native __Update @0x1f9890 bhi, @0x1f9996-9a42 (step D/(N+1) @0x1f99ec,
  // +0.5 pool @0x1f9ab0 then vcvt.s32 @0x1f9a0e/12, endpoint @0x1f9a42).
  const xs = (pts) => pts.map((p) => [p.x, p.y]);
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 17, 0)), [[17, 0]]); // D=17 <= 17.5
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 0, 0)), [[0, 0]]); // D=0 still dabs the endpoint
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 18, 0)), [[9, 0], [18, 0]]); // N=1, step 9
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 35, 0)), [[12, 0], [23, 0], [35, 0]]); // N=2 -> 3 dabs
  assert.equal(roP6ScratchDabPoints(0, 0, 200, 0).length, 12); // N=11 -> 12 dabs
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 30, 40)), [[10, 13], [20, 27], [30, 40]]); // D=50, N=2
  assert.deepEqual(xs(roP6ScratchDabPoints(50, 50, 50, 250)).map((p) => p[1]),
    [67, 83, 100, 117, 133, 150, 167, 183, 200, 217, 233, 250]); // 200px vertical, spacing 200/12
});

test('raster dab: max-accumulate, per-tile clip, gap and outside centers', () => {
  const r = createRoP6ScratchRaster();
  const raised = r.dab(50, 150);
  assert.ok(raised > 3000, `one fresh dab raises thousands of pixels (${raised})`);
  assert.equal(r.alphaAt(0, 50, 150), 255);
  assert.equal(r.alphaAt(0, 80, 150), 127); // dx=30 ring
  assert.equal(r.alphaAt(0, 85, 150), 0); // dx=35 outside the disk
  assert.equal(r.alphaAt(1, 50, 150), 0); // tile1 untouched
  const v = r.version;
  assert.equal(r.dab(50, 150), 0, 're-dab of the same disk raises nothing (max, @0x1f954a ble)');
  assert.equal(r.version, v, 'no raise -> no version bump');
  assert.equal(r.dab(274, 150), 0, 'gap center (100<=x<448, >35 from both tiles) clears nothing');
  assert.deepEqual(r.percentages()[1], 0);
  // A center outside the tile still clears edge pixels within the disk
  // (the loop box is clipped per image, the center is not).
  const r2 = createRoP6ScratchRaster();
  r2.dab(120, 150); // 20px into the gap from tile0's right edge
  assert.equal(r2.alphaAt(0, 99, 150), 255); // dx=-21, d2=441 <= 624
  assert.equal(r2.alphaAt(0, 85, 150), 0); // dx=-35, d2=1225 > 1224
  const r3 = createRoP6ScratchRaster();
  r3.dab(-10, -10);
  assert.equal(r3.alphaAt(0, 0, 0), 255); // d2=200 <= 624, clipped not wrapped
  assert.equal(r3.alphaAt(0, 99, 299), 0);
});

test('percentages: per-tile sum*100/(255*w*h), win is the AVERAGE >= 80 (one full tile is 50)', () => {
  const r = createRoP6ScratchRaster();
  const fill = (x0) => {
    for (let y = -20; y <= 320; y += 10) for (let x = x0 - 20; x <= x0 + 120; x += 10) r.dab(x, y);
  };
  fill(0);
  assert.deepEqual(r.percentages(), [100, 0]);
  assert.equal(r.average(), 50);
  assert.equal(r.complete(), false, 'avg @0x1f98ea, bge 80.0 @0x1f98fa: one tile alone never wins');
  fill(448);
  assert.deepEqual(r.percentages(), [100, 100]);
  assert.equal(r.average(), 100);
  assert.equal(r.complete(), true);
});

test('segment stroke matches the independent native oracle (200px stroke = 22.8% avg)', () => {
  // Oracle numbers from the F1 verifier's from-words raster (separate code):
  // a 200px vertical stroke fully inside tile0 -> tile0 45.6%, avg 22.8%.
  const r = createRoP6ScratchRaster();
  for (const p of roP6ScratchDabPoints(50, 50, 50, 250)) r.dab(p.x, p.y);
  const [p0, p1] = r.percentages();
  assert.ok(Math.abs(p0 - 45.6) < 0.4, `tile0 ${p0} vs oracle 45.6`);
  assert.equal(p1, 0);
  assert.ok(Math.abs(r.average() - 22.8) < 0.2, `avg ${r.average()} vs oracle 22.8`);
  // Re-rubbing the identical stroke adds exactly 0 (max-accumulate).
  const before = r.average();
  for (const p of roP6ScratchDabPoints(50, 50, 50, 250)) r.dab(p.x, p.y);
  assert.equal(r.average(), before);
  // 100 interior-gap dabs clear exactly 0 on a fresh raster.
  const g = createRoP6ScratchRaster();
  for (let k = 0; k < 100; k += 1) g.dab(150 + (k % 250), 150);
  assert.equal(g.average(), 0);
});

test('custom tile sets: denominators are per-image (w*h), count averaged', () => {
  const r = createRoP6ScratchRaster([{ x: 0, y: 0, w: 10, h: 10 }, { x: 100, y: 0, w: 20, h: 5 }]);
  r.dab(5, 5); // whole 10x10 tile is inside the inner disk (max d2=50)
  assert.deepEqual(r.percentages(), [100, 0]);
  assert.equal(r.average(), 50);
  assert.equal(r.alphaAt(9, 0, 0), 0, 'bad tile index reads 0');
  assert.equal(r.alphaAt(0, 10, 0), 0, 'out-of-tile pixel reads 0');
});

// Actual THEATER __Update + __ProcImageScratch executed in Unicorn at
// 5579f07661438243aa19ca02af8fd28e68f5b6d34eedcb39774edef542ac72a6.
// Absolute interpolation @0x1f99fc-22 precedes widget translation @0x1f92f8.
// The 84,293 to 76,192 segment rounds interpolated centers in absolute
// screen coordinates before widget translation. Its third dab lands at
// local 80,242 with the post-layout origin and would land at 80,243 with
// the stale origin because f32 accumulation crosses an integer boundary.
for (const [name, points, sum, hash] of [
  ['left', [-20, 150, 120, 150], 1510896, '48987c22bffce7df2502803c1f977878ff3728ad46a324b34543069cf5d8150f'],
  ['top', [50, -20, 50, 120], 2184531, '1ae59f52603a004fd8118a2c6dac6ac625991f698e86ab5d94b990469822ef6c'],
  ['corner', [-20, -20, 20, 20], 575435, '2670ffce53d3ed549d6e3fbedb5f457425b683836a840355750339e6f51c854e'],
  ['diagonal', [84, 293, 76, 192], 1666072, '5c63980ced8e2b62f07eb7e90ec720a4204aef6df9133ddc593aefe0ed8e2cc7'],
]) {
  test(`screen-frame interpolation matches every native mask byte crossing the ${name} edge`, () => {
    const r = createRoP6ScratchRaster();
    const dabs = roP6ScratchDabPoints(...points);
    if (name === 'left') assert.deepEqual(dabs.map((p) => p.x), [-4, 11, 27, 42, 58, 73, 89, 104, 120]);
    if (name === 'top') assert.deepEqual(dabs.map((p) => p.y), [-4, 11, 27, 42, 58, 73, 89, 104, 120]);
    if (name === 'diagonal') assert.deepEqual(dabs[2], { x: 80, y: 242 });
    for (const p of dabs) r.dab(p.x, p.y);
    assert.equal(r.tiles[0].sum, sum);
    assert.equal(createHash('sha256').update(r.tiles[0].mask).digest('hex'), hash);
    assert.equal(r.tiles[1].sum, 0);
  });
}

test('fractional boundary feeds convert absolute screen coordinates to s16 before translating', () => {
  assert.deepEqual(ROP6_SCRATCH_ORIGIN, { x: 362, y: 235 });
  assert.deepEqual(roP6ScratchDabPoints(-0.75, -0.75, -0.75, -0.75), [{ x: -1, y: -1 }]);
  const m = createRoP6Minigame({ game: 'scratch', win: 302, lose: 303 }).state;
  m.scratchPress(-0.75, -0.75);
  m.scratchMove(-0.75, -0.75);
  const r = createRoP6ScratchRaster();
  r.dab(-1, -1);
  assert.deepEqual(m.scratchRaster.tiles[0].mask, r.tiles[0].mask, 'trunc(local) would instead stamp at (0,0)');
});
});

// --- tests/rop6-screens.test.js ---
await __suiteDescribe("rop6-screens", async () => {
/** RoP6 (회색도시 2) player-screen proofs — real pack-6 bytes only.
 *
 * Two real data sources, both shipped:
 *  - `public/assets6/containers/gameui.png` decoded through `ftt.js` and parsed by
 *    `src/ui/rop6/forms.js` (the SAME pipeline the runtime uses);
 *  - `public/assets6/blobs/script000.png/container.bin` run through the interpreter
 *    `src/game/rop6/vm.js` to obtain a REAL talk line (block 5010) and a REAL
 *    choice (block 3010) rather than synthetic shapes.
 * Engine-rule addresses cite `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32` (records J-ui.md / I-vm.md / K-draw.md).
 * Nothing here is inherited from pack 5's dialogue/screens layer.
 * Run: node --test tests/rop6-screens.test.js
 */
 // [p6-VD] the 33 ms guest frame

const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');
const A6 = path.join(ROOT, 'public', 'assets6');

function loadForms() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  const { forms } = parseRoP6Forms(dec.get('/0'), blobs);
  const byId = (id) => forms[id - 1];
  return { forms, byId, blobs, info: dec.get('/0') };
}
function loadChunks() {
  const bytes = fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin'));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  return { chunks: rop6ChunksFromDecode(decoded), decoded };
}

/** Resolve every MOTION wait (never a verdict) so a block advances to its talk /
 *  choice op; the census discipline (no auto-win): verdict parks are LEFT parked. */
function resolveMotion(sess, st) {
  if (st.waits.includes('text')) sess.advanceText();
  const motion = ['mono', 'field', 'fieldzoom', 'flashlightcam', 'camera', 'camera2', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'talk', 'goal', 'flashlight', 'delay'];
  if (st.waits.some((w) => motion.includes(w))) {
    sess.resolveTalk(); sess.resolveField(); sess.resolveCamera(); sess.resolveObj(); sess.resolveFade();
    sess.resolveEffect(); sess.resolveCover(); sess.resolveEffWait(); sess.resolveStaff(); sess.resolveCutIn();
    sess.resolveGoal(); sess.resolveMono(); sess.resolveFlashLight(); sess.stepFades();
  }
}
function driveUntil(id, predicate, cap = 900) {
  const { chunks } = loadChunks();
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(id);
  for (let i = 0; i < cap; i += 1) {
    // [p6-VD] one guest frame per tick (+33 ms), not the wall clock: `tick()`
    // with no clock reads Date.now(), and a tight loop spends ~0 ms, so an op121
    // wait (SECONDS since SetDelayT @0x1b061c x1000) would never elapse here.
    const st = sess.tick(1000 + i * ROP6_FRAME_PERIOD_MS);
    const evs = sess.takeEvents();
    const found = predicate(sess, st, evs);
    if (found && found.stop) return { sess, value: found.value };
    if (st.waits && st.waits.includes('choice')) { /* leave open for predicate next iter */ }
    else if (st.waits) resolveMotion(sess, st);
    if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') break;
  }
  return { sess, value: null };
}

const { byId, blobs, info: UIINFO } = loadForms();

// ---------------------------------------------------------------- talk surface
test('the talk form (2) exposes a real, visible, release-inside advance target', () => {
  const adv = roP6TalkAdvanceTarget(byId(ROP6_TALK_FORM));
  assert.equal(adv.offset, ROP6_TALK_ADVANCE_OFFSET, '@836 Panel (forms.js id 2 driver EventTalk @0x163e99)');
  assert.deepEqual(adv.rect, { x: 0, y: 0, w: 1280, h: 768 }, 'runtime full-frame band (zoom-1.0 band store = authored)');
  assert.equal(adv.visibleWithoutShow, true, 'authored id 0x4001 (bit15 clear) — no Show needed to advance');
  assert.throws(() => roP6TalkAdvanceTarget(byId(3)), (e) => e.code === 'rop6-ui-not-talk-form');
});

test('a real tap activates the talk band (release-inside, type 3), never a press', () => {
  const screen = mountRoP6Screen(byId(ROP6_TALK_FORM));
  assert.equal(screen.controls.length, 5, 'shown touchable controls in form 2');
  assert.equal(screen.driver, 'EventTalk');
  const down = screen.session.press(640, 400); // a press must not activate
  assert.notEqual(down.status, 'fire', 'press delivers an event but the game gates on type 3');
  const up = screen.session.release(640, 400);
  assert.ok(up.status === 'fire' || up.status === 'unhandled' || up.status === 'bubble');
  const tap = screen.tap(640, 400);
  assert.equal(tap.hit, 836, 'the tap resolves to the advance panel @836');
  assert.equal(tap.activated, true, 'release inside the panel = the engine activation shape (J-ui §1.3)');
});

test('block 5010 is a real talk line: speaker 6, Korean text, reveal still pending', () => {
  const { sess, value } = driveUntil(5010, (s, st, evs) => {
    const p = evs.find((e) => e.k === 'print' && e.text);
    if (p) return { stop: true, value: { nameId: p.speaker, voice: p.voice, text: p.text } };
    if (st.waits && st.waits.includes('text')) return { stop: true, value: { ...s.vmPrintState() } };
    return null;
  });
  assert.ok(value && value.text, 'a print op executed on real bytes');
  const layout = roP6TalkLayout(
    { nameId: value.nameId, voice: value.voice, text: value.text, typing: true, ack: false, align: 0, inputMode: 0, autoTimer: 0 },
    { x: 0, y: 560, width: 1180, height: 26, lineHeight: 8 },
  );
  assert.ok(layout.plain.length > 0, 'non-empty display text after tag strip');
  assert.ok(/[가-힣]/.test(layout.plain), 'contains Hangul syllables (real Korean dialogue)');
  assert.ok(layout.lines.length >= 1);
  assert.equal(layout.awaitingReveal, true, 'typing && !ack -> the reveal is unfinished (op64 sets ack=false)');
  assert.equal(layout.speaker, 6);
  assert.equal(sess.waits().includes('text'), true, 'the block is parked on the text wait until the reveal completes');
});

// ------------------------------------------------------------ choice surface
test('the Sel2/Sel3 forms ship authored-hidden answer rows that a shown tap reaches', () => {
  const two = roP6ChoiceRows(byId(ROP6_SELECT_TWO_FORM));
  const three = roP6ChoiceRows(byId(ROP6_SELECT_THREE_FORM));
  assert.equal(two.length, 2, 'form 4 has 2 answer cells');
  assert.equal(three.length, 3, 'form 5 has 3 answer cells');
  assert.ok(two.every((r) => r.authoredHidden), 'id-word 0xc001 (bit15) — revealed only at Show');
  assert.deepEqual(two.map((r) => r.rect.y), [175, 296], 'rows stack in authored order @664/@696');
  assert.deepEqual(three.map((r) => r.rect.y), [139, 241, 342], 'three rows @832/@864/@896');
  assert.throws(() => roP6ChoiceRows(byId(2)), (e) => e.code === 'rop6-ui-not-select-form');
});

// [p6-VPF] F8: with form bytes the rows ride the OnResize cascade (x=0 band;
// raw -640 + half(1280) under the unity-zoom raw store, audit codex A-01).
test('choice rows anchor to the x=0 device band; row art offsets pinned', () => {
  const two = roP6ChoiceRows(byId(ROP6_SELECT_TWO_FORM), { formBytes: blobs[3] });
  assert.equal(two.length, 2);
  assert.ok(two.every((r) => r.anchored), 'cascade outputs feed the rects');
  assert.deepEqual(two.map((r) => [r.rect.x, r.rect.y, r.rect.w, r.rect.h]),
    [[0, 175, 1350, 85], [0, 296, 1350, 85]], 'twins @664/@696 anchor to x=0');
  const three = roP6ChoiceRows(byId(ROP6_SELECT_THREE_FORM), { formBytes: blobs[4] });
  assert.deepEqual(three.map((r) => [r.rect.x, r.rect.y, r.rect.w, r.rect.h]),
    [[0, 139, 1350, 85], [0, 241, 1350, 85], [0, 342, 1350, 85]], 'twins @832/@864/@896 anchor to x=0');
  // Anchored taps: the old (200,210) point still hits row 0; x=0 is the edge.
  assert.equal(roP6HitChoice(two, 200, 210), 0);
  assert.equal(roP6HitChoice(two, 0, 210), 0, 'x=0 is the anchored left edge');
  assert.equal(roP6HitChoice(two, 1350, 210), null, 'right edge 1350 is outside [0,1350)');
  // Row art blobs (steady _sgAns{n}; _sgSAns{n} waits on a cursor model).
  assert.deepEqual([...ROP6_CHOICE_ART[4].ans], [248, 412]);
  assert.deepEqual([...ROP6_CHOICE_ART[5].ans], [252, 416, 580]);
});

test('row geometry: shipped rects already reach into the frame; placeRoP6ChoiceRows centred', () => {
  const rows = roP6ChoiceRows(byId(ROP6_SELECT_TWO_FORM));
  // authored band x=-639..712 so x=200 of the 1280 design frame IS inside row 0
  assert.equal(roP6HitChoice(rows, 200, 210), 0, 'row 0 hit');
  assert.equal(roP6HitChoice(rows, 200, 330), 1, 'row 1 hit');
  assert.equal(roP6HitChoice(rows, 200, 50), null, 'above both rows');
  const placed = placeRoP6ChoiceRows(3, { x: 100, y: 200, w: 1000, h: 500, rowHeight: 85, gap: 12 });
  assert.equal(placed.length, 3);
  assert.deepEqual(placed.map((r) => r.rect.y), [311, 408, 505], 'centred column, gaps respected');
  assert.throws(() => placeRoP6ChoiceRows(4, { x: 0, y: 0, w: 10, h: 10 }), (e) => e.code === 'rop6-ui-row-count');
});

test('block 45034 is a real Sel3: 3 answers park on choice (the VP5 stage)', () => {
  const { value } = driveUntil(45034, (s, st, evs) => {
    if (evs.some((e) => e.k === 'select-show')) { const cs = s.vmChoiceState(); return { stop: true, value: cs }; }
    if (st.waits && st.waits.includes('choice')) { const cs = s.vmChoiceState(); if (cs.answers.length) return { stop: true, value: cs }; }
    return null;
  });
  assert.ok(value && value.open, '45034 parks on choice');
  assert.equal(value.answers.length, 3, 'three answers (form 5)');
  assert.ok(value.answers.every((a) => typeof a.text === 'string' && a.text.length > 0), 'all three carry text');
});

test('block 3010 is a real choice: 2 answers (branches 11/12), tag-byte question', () => {
  const { value } = driveUntil(3010, (s, st, evs) => {
    if (evs.some((e) => e.k === 'select-show')) { const cs = s.vmChoiceState(); return { stop: true, value: cs }; }
    if (st.waits && st.waits.includes('choice')) { const cs = s.vmChoiceState(); if (cs.answers.length) return { stop: true, value: cs }; }
    return null;
  });
  assert.ok(value && value.answers.length === 2, `expected 2 answers, got ${value && value.answers.length}`);
  assert.deepEqual(value.answers.map((a) => a.branch), [11, 12], 'op102 branch u32@12, real corpus values');
  const model = roP6ChoiceModel(value);
  assert.equal(model.count, 2);
  assert.equal(model.expectedForm, ROP6_SELECT_TWO_FORM, '2 answers -> Sel2');
  assert.ok(model.question && /[가-힣]/.test(stripRoP6TagBytes(model.question)), 'a Korean question');
  assert.equal(model.answers[0].text !== model.answers[1].text, true, 'distinct options');
});

test('a choice answered by a real tap closes the select and publishes the branch', () => {
  const rows = roP6ChoiceRows(byId(ROP6_SELECT_TWO_FORM));
  // Drive block 3010, tap row 1 on the mounted Sel2 form, feed the resolved index to the VM.
  const { chunks } = loadChunks();
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(3010);
  const screen = mountRoP6Screen(byId(ROP6_SELECT_TWO_FORM));
  let answered = null;
  for (let i = 0; i < 900 && !answered; i += 1) {
    const st = sess.tick();
    sess.takeEvents();
    if (st.waits && st.waits.includes('choice') && sess.vmChoiceState().answers.length) {
      const tap = screen.tap(200, 330); // inside row 1
      assert.equal(tap.hit, 696, 'the tap resolved to answer cell @696 (row 1)');
      assert.equal(tap.activated, true);
      const index = roP6HitChoice(rows, 200, 330);
      const rc = sess.answerChoice(index);
      assert.equal(rc, null, `answerChoice accepted row ${index}`);
      answered = sess.vmChoiceState().answer;
    } else if (st.waits) resolveMotion(sess, st);
    if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') break;
  }
  assert.deepEqual(answered, { index: 1, branch: 12 }, 'row 1 -> answerChoice(1) -> branch 12, select closed');
  assert.equal(sess.vmChoiceState().open, false);
});

test('a rejected choice index never closes the select and never throws', () => {
  const { chunks } = loadChunks();
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(3010);
  let sawChoice = false;
  for (let i = 0; i < 900; i += 1) {
    const st = sess.tick();
    sess.takeEvents();
    if (st.waits && st.waits.includes('choice') && sess.vmChoiceState().answers.length) {
      sawChoice = true;
      const rc = sess.answerChoice(5); // out of range on a 2-option select
      assert.equal(typeof rc, 'string', 'bad index returns a named error, not a throw');
      assert.match(rc, /bad-choice:5:of2/);
      assert.equal(sess.vmChoiceState().open, true, 'a rejected pick leaves the choice open');
      break;
    } else if (st.waits) resolveMotion(sess, st);
    if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') break;
  }
  assert.ok(sawChoice, 'reached a real open choice');
});

// ---------------------------------------------------- pack-6 text layout rules
test('wrap uses the pack-6 rule (exact fit CONTINUES) and the EFont+0x2c pitch', () => {
  const make = (width) => roP6TalkLayout(
    { nameId: 1, voice: 0, text: '가나다라마바', typing: true, ack: false, align: 0, inputMode: 1, autoTimer: 0 },
    { x: 0, y: 0, width, height: 10, lineHeight: 0, measure: () => 10 },
  );
  // 6 glyphs x 10px = 60px total. At width 60 the line does NOT break (pack 6),
  // pack 5 had a clean break at ==max; width 20 forces multiple rows.
  assert.equal(make(60).lines.length, 1, 'exact fit (acc == maxWidth) continues @0x192dc6');
  assert.equal(make(50).lines.length, 1);
  assert.ok(make(20).lines.length >= 2, 'over-long wraps');
});

test('tag control bytes are stripped for display by the device dispatch (the colour digit too)', () => {
  const raw = '\u00077생각하던 ...\u000b';
  const lay = roP6TalkLayout({ nameId: -1, voice: -1, text: raw, typing: false, ack: true, align: 0, inputMode: 1, autoTimer: 0 }, { width: 400, height: 12 });
  assert.equal(lay.tagBytes, true, 'raw carried C0 tokens');
  assert.ok(!/[\u0000-\u0008\u000b-\u001f]/.test(lay.plain), 'plain has no C0 controls left');
  // [p6-TXT] RC2-02: 0x07 drops itself AND the next byte (the colour digit,
  // CalculateLine theater `ldrb r0,[r3],#1` @0x23bc00) - the old strip kept
  // the digit and painted "7생각하던". The shipped shape always has a digit.
  assert.equal(lay.plain, '생각하던 ...', 'no stray colour digit in the display text');
  assert.equal(stripRoP6TagBytes('\u00077가\u0008나\t다\n라\u000b'), '가나\t다\n라', 'tab/newline kept, tags + colour digit dropped');
  assert.equal(stripRoP6TagBytes('\u00077막 자정이다. 밤은 아직도 길다.\u000b'), '막 자정이다. 밤은 아직도 길다.', 'New Game line 1 (block 21000): no stray 7');
  // A 0x07 before a Hangul syllable swallows its LEAD byte in strict-original (5 shipped
  // oddballs, e.g. block 55107 "<07>에", ROP6-B01); the device draws the two stray
  // continuation bytes as 1-byte Latin-1 code units, never U+FFFD.
  assert.equal(stripRoP6TagBytes('\u0007에 버튼', { patchPolicy: STRICT_ORIGINAL_ROP6_POLICY }), '\u0097\u0090 버튼');
});

// -------------------------------------------------------------- screen registry
test('the seam registry opens the census-critical local forms and the net-family parks are MOTION (P6-X H4)', () => {
  const open = rop6OpenableSeams();
  for (const k of ['talk', 'talent', 'qte', 'costume', 'choice', 'minigame']) assert.ok(open.includes(k), `openable includes ${k}`);
  // P6-AX (loop step 5): order = blocks desc (fixture qte 186 / minigame 101;
  // talent joins costume/clear/network with no counted roots — the parks are motion).
  assert.deepEqual(open, ['talk', 'qte', 'choice', 'minigame', 'itempop', 'printpopup', 'talent', 'costume']);
  for (const [kind, row] of Object.entries(ROP6_SEAM_SCREENS)) {
    assert.match(row.cite, /@0x[0-9a-f]{4,8}/, `${kind} cite`);
    if (row.verdict === 'local') {
      assert.ok(row.formIds.length > 0, `${kind} names a form`);
    } else {
      assert.equal(row.verdict, 'motion', `${kind} is a motion park, not a refused verdict`);
      assert.equal(row.formIds.length, 0, `${kind} has no offline form (none exists on device either)`);
      assert.equal(row.refusal, 'rop6-ui-no-offline-content', `${kind} names the MISSING CONTENT, not a stopped loop`);
    }
  }
  // the blocks numbers are the SHIPPED fixture tally (diffed below against the
  // JSON so a census drift fails this test instead of shipping a stale row).
  assert.equal(ROP6_SEAM_SCREENS.talent.blocks, null, 'no talent seam remains in the fixture (park is motion)');
  assert.equal(ROP6_SEAM_SCREENS.qte.blocks, 186, 'fixture seam:wait:qte (181 + 5 former-talent roots)');
  assert.equal(ROP6_SEAM_SCREENS.minigame.blocks, 101, 'fixture seam:wait:minigame (AO T-regen: 88 -> 101; fixture arithmetically closed at 39618)');
  assert.equal(ROP6_SEAM_SCREENS.costume.blocks, null, 'no costume seam remains in the fixture (park is motion)');
  assert.equal(ROP6_SEAM_SCREENS.clear.blocks, 0);
  assert.equal(ROP6_SEAM_SCREENS.network.blocks, 0);
  // P6-X: the costume row is the LOCAL economy screen; what stays refused is
  // the PURCHASE GRANT (no offline writer), not the park.
  assert.deepEqual(ROP6_SEAM_SCREENS.costume.formIds, [20]);
  assert.equal(ROP6_SEAM_SCREENS.costume.park.refusal, 'rop6-ui-cos-buy-is-server-verdict');
  assert.match(ROP6_SEAM_SCREENS.costume.park.cite, /0x151f54/);
  // P6-AX (loop step 5): the talent row is the LOCAL talent screen; what stays
  // refused is the earned VERDICT (each answer needs its tap), not the park.
  assert.deepEqual(ROP6_SEAM_SCREENS.talent.formIds, [23]);
  assert.equal(ROP6_SEAM_SCREENS.talent.park.refusal, 'rop6-ui-talent-verdict-unresolved');
  assert.match(ROP6_SEAM_SCREENS.talent.park.cite, /resolveTalent/);
});

test('the seam blocks equal the shipped reachability fixture tally', () => {
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-vm', 'reachability.json'), 'utf8'));
  assert.equal(fx.tally.seam['seam:wait:qte'], ROP6_SEAM_SCREENS.qte.blocks);
  assert.equal(fx.tally.seam['seam:wait:minigame'], ROP6_SEAM_SCREENS.minigame.blocks);
  // The motion family left the seam tally exactly when the rows became motion:
  for (const k of ['seam:wait:network', 'seam:wait:clear', 'seam:wait:costume', 'seam:wait:talent']) assert.equal(fx.tally.seam[k], undefined, `${k} must be gone from the fixture`);
});

test('talent / jigsaw / tutorial screens open and activate on a real tap', () => {
  const talent = mountRoP6Screen(byId(23));
  assert.equal(talent.controls.length, 8, 'shown Talent cells @2792..@4684');
  const t = talent.tap(180, 390);
  assert.equal(t.activated, true, 'a tap on the shown cell activates (reverse-z: the top overlay @4684 wins)');
  assert.equal(t.hit, 4684);
  const jig = mountRoP6Screen(byId(9));
  assert.equal(jig.controls.length, 1);
  assert.equal(jig.tap(0 + 65, 0 + 60).hit, 356);
  const tut = mountRoP6Screen(byId(36)); // MiniGame_QTE / Tutorial element lane (forms.js id 36)
  assert.equal(tut.tap(640, 384).hit, 72);
});

test('openRoP6Seam returns named info (never throws) for the motion parks and mounts the local kinds', () => {
  for (const kind of ['clear', 'network']) {
    const r = openRoP6Seam(kind, { formFor: byId });
    assert.equal(r.refusal, ROP6_SEAM_SCREENS[kind].refusal, `${kind} names its refusal`);
    assert.equal(r.verdict, 'motion', `${kind} is a motion park`);
    assert.equal(r.motion, 'resolveNet', `${kind} releases through the engine's own resume path`);
    assert.deepEqual(r.screens, [], `${kind} has no offline content`);
    assert.ok(r.cite, `${kind} cites the byte lane`);
  }
  const t = openRoP6Seam('talent', { formFor: byId });
  assert.equal(t.screens.length, 1);
  assert.equal(t.screens[0].formId, 23);
  assert.equal(t.park.refusal, 'rop6-ui-talent-verdict-unresolved', 'the motion park still reports the earned verdict');
  // P6-S: costume opens (the economy screen), and its purchase park still
  // reports the named refusal WITHOUT throwing (trap: a refusal must not
  // crash its caller).
  const c = openRoP6Seam('costume', { formFor: byId });
  assert.equal(c.refused, undefined);
  assert.equal(c.screens.length, 1);
  assert.equal(c.screens[0].formId, 20);
  assert.equal(c.park.refusal, 'rop6-ui-cos-buy-is-server-verdict');
  assert.throws(() => openRoP6Seam('nonsense', {}), (e) => e.code === 'rop6-ui-unknown-seam');
});

// ------------------------------------------------------- P6-S costume economy
test('the costume store replicates GameSwitch GetCosData/SetCosData byte lanes', () => {
  const st = createRoP6CostumeStore({ charCount: 2, theater: false });
  // fresh: wear memset 0 (@0x151e6a), buy memset -1 (@0x151e72)
  assert.equal(st.getCosData(0, 0, 0), 0, 'fresh head wear 0');
  assert.equal(st.wear.length, 2 * 2, 'wear i32[2*charCount] (2 slots/char @0x151ede)');
  assert.equal(st.buy[0], -1, 'fresh buy -1');
  // GetCosData mode 2 -> 0 (@0x151ee8); bad i / a== -1 -> -1 (@0x151eb8-1ed0)
  assert.equal(st.getCosData(0, 0, 2), 0);
  assert.equal(st.getCosData(-1, 0, 0), -1);
  assert.equal(st.getCosData(0, -1, 0), -1);
  // mode 1 = buy, falls back to wear when buy == -1 (@0x151ef2-1ef8)
  assert.equal(st.getCosData(0, 0, 1), 0, 'buy -1 -> wear 0');
  st.buy[0] = 7;
  assert.equal(st.getCosData(0, 0, 1), 7, 'buy override wins (mode 1)');
  assert.equal(st.getCosData(0, 0, 0), 0, 'mode 0 reads WEAR, ignores buy');
  st.buy[0] = -1;
  // SetCosData mode 0 requires GetCosBuyState > 1 (ownGate=2, @0x15210a cmp #1;ble)
  const locked = st.setCosData(0, 0, 5, 0);
  assert.equal(locked.written, false, 'equip an unowned costume is LOCKED, never silently allowed');
  assert.equal(locked.why, 'locked');
  st.setCosBuyState(0, 0, 5, 2); // own it (state 2 == owned, > 1)
  assert.equal(st.getCosBuyState(0, 0, 5), 2, 'owned index 400*0+200*0+5 @0x152090');
  const eq = st.setCosData(0, 0, 5, 0);
  assert.equal(eq.written, true, 'once owned, wear write lands');
  assert.equal(st.wear[0], 5, `wear[a + i*2] = cos (@0x152116)`);
  // mode 1 writes buy; cos -1 allowed = reset (@0x1520f6)
  assert.equal(st.setCosData(0, 1, -1, 1).written, true, 'mode 1 accepts the -1 sentinel');
  // mode 2 is a no-op (@0x1520ea)
  assert.equal(st.setCosData(0, 0, 9, 2).written, false);
  // ReturnScriptCosData (@0x152121): buy[2i]=buy[2i+1]=-1
  st.buy[2] = 42;
  st.returnScriptCosData(1);
  assert.deepEqual([st.buy[2], st.buy[3]], [-1, -1], 'script-cos reset both parts');
});

test('the costume save lane is byte-exact (4 + 16*charCount) and round-trips', () => {
  const N = 3;
  const st = createRoP6CostumeStore({ charCount: N });
  st.setCosBuyState(0, 0, 1, 2);
  st.setCosData(0, 0, 1, 0); // wear[0] = 1
  st.setCosData(2, 1, -1, 1); // buy[5] = -1
  const lane = st.encodeLane();
  assert.equal(lane.length, 4 + 16 * N, 'GetUserCosDataSize @0x151e01: (N<<4)+4');
  assert.equal(new DataView(lane.buffer).getInt32(0, true), N, 'i32 charCount header @0x151dbe');
  const back = createRoP6CostumeStore({ charCount: N });
  const r = back.decodeLane(lane);
  assert.equal(r.charCount, N);
  assert.equal(back.wear[0], 1, 'wear restored');
  assert.deepEqual(Array.from(back.buy), Array.from(st.buy), 'buy restored verbatim');
  // a short lane refuses by name, never reads past the buffer
  assert.match(back.decodeLane(lane.subarray(0, 6)).refusal ?? '', /rop6-ui-cos-lane-short/);
});

test('the costume screen (real form 20) equips by a real tap once owned, stays locked fresh', () => {
  const form = byId(ROP6_COSTUME_FORM);
  assert.equal(form.formId, 20, 'registry row 20 is cBaseFormCharacterMenu');
  const store = createRoP6CostumeStore({ charCount: 2, theater: false });
  const cs = mountRoP6CostumeScreen(form, { store, charIndex: 0 });
  // role cells all authored-visible (id 0x4001), pinned against the array length.
  const authored = cs.authoredControls.map((c) => c.offset);
  assert.ok(authored.includes(2312) && authored.includes(5136) && authored.includes(8488), 'head/body bands + default authored-visible');
  // FRESH store: a head-band tap finds no owned slot -> locked, wear untouched.
  const hp = rop6FindTapPointFor(cs.screen, 2312);
  assert.ok(hp, 'the head band is reachable through the real hit-test');
  const t0 = cs.tapCostume(hp.x, hp.y);
  assert.equal(t0.hit, 2312);
  assert.equal(t0.activated, true, 'release-inside activates the head band (type 3)');
  assert.equal(t0.economy.action, 'locked', 'no grant exists -> the census is honest, nothing auto-won');
  assert.equal(store.wear[0], 0, 'a locked tap does not write the wear array');
  // Grant head slot 4 (the host / a settled verdict lane owns this — not the screen).
  store.setCosBuyState(0, 0, 4, 2);
  const t1 = cs.tapCostume(hp.x, hp.y);
  assert.equal(t1.economy.action, 'equip');
  assert.equal(t1.economy.to, 4, 'advance to the next owned costume');
  assert.equal(store.wear[0], 4, 'the tap drove SetCosData mode 0 into the wear array');
  // Default button with nothing default-owned stays locked.
  const dp = rop6FindTapPointFor(cs.screen, 8488);
  assert.equal(cs.tapCostume(dp.x, dp.y).economy.action, 'locked', 'default (costumeIdx 0) not owned -> locked');
  // Purchase is refused BY NAME, never a throw.
  const buy = cs.buy(4, 0);
  assert.equal(buy.refused, 'rop6-ui-cos-buy-is-server-verdict');
  assert.ok(buy.cite.includes('StartScriptNetwork') && buy.cite.includes('Set2BitSwitch'), 'buy refusal cites the netFlag/2-bit lane');
  // the listing names its catalog gap (costume.png DataManager not decoded).
  assert.equal(cs.listing(0).capacity, 200, 'movs #0xc8 @0x152092: 200 slots/part');
  assert.equal(cs.listing(0).catalog.refusal, 'rop6-ui-cos-catalog-undecoded');
});

// ------------------------------------------------------- P6-S menu reachability
test('every shipped form has exactly one menu-reach verdict row (no estimate)', () => {
  const seen = new Set();
  for (const r of ROP6_MENU_REACH) {
    assert.ok(!seen.has(r.formId), `form ${r.formId} listed twice`);
    seen.add(r.formId);
    assert.ok(typeof r.why === 'string' && r.why.length > 0, `form ${r.formId} reason`);
    if (String(r.verdict).startsWith('wired')) assert.match(r.why, /@0x[0-9a-f]{4,8}/, `form ${r.formId} wired cite`);
  }
  assert.equal(seen.size, 56, 'all 56 ids accounted for');
  const c = roP6MenuReachCensus();
  assert.equal(c.total, ROP6_MENU_REACH.length);
  assert.equal(c.wiredForms.length + c.refusedForms.length, 56);
  // P6-X H7: EpisodeMenu (28) is no longer in the refused set — its list is
  // local; [p6-EB §S7] form 37 wired too (Create @0x1725e8, field [M+0x14c] @0x17110d, task 48 @0x171848; bridge gates @0x1dc310/36c/400 + latch @0x1dc480); [P6-CI D1] 26/27/30 wired-surface via the hub — the four genuinely server-fed forms stay refused.
  for (const id of [32, 34, 38, 39]) {
    assert.ok(c.refusedForms.includes(id), `server-fed ${id} refused`);
  }
  assert.ok(!c.refusedForms.includes(28), '28 refused is GONE (the H7 label was over-broad)');
  assert.ok(c.wiredForms.includes(28), '28 wired via the local row lane');
  // the in-game menu lane reaches the five sub-menus + the menu itself.
  for (const id of [17, 18, 19, 20, 21, 22]) assert.ok(c.wiredForms.includes(id), `ingame lane ${id} wired`);
});

test('P6-X: every local openable form mounts, and every mountable one activates under a real tap', () => {
  // THE COMPLETE OPENABLE LIST, closed by bytes: for each registry-`local`
  // form, either a shown-touchable control resolves through the REAL hit-test
  // and a press+release ACTIVATES it, or the form is on the named
  // zero-touchable set {8, 24, 35} (measured: every control carries id-word
  // 0x1/0x8001 -> bit14 clear -> Touchable test (id&0x1c000)==0x4000 @0x10f2f5
  // never passes; forms 8/35 interactions are the drag/P6-R lanes, 24 never
  // constructs). The fixture re-pins the same counts from the shipped bytes.
  const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-screens', 'openable.json'), 'utf8'));
  const zero = fixture.touchable.filter((t) => t.shownTouchable === 0).map((t) => t.formId);
  assert.deepEqual(zero, [8, 24, 35], 'fixture zero-touchable set');
  for (const id of rop6FormMapCensus().localOpenable) {
    const form = byId(id);
    const t = fixture.touchable[id - 1];
    assert.equal(t.registered, form.regOrder.length, `form ${id} registered count matches fixture`);
    if (zero.includes(id)) {
      assert.equal(t.shownTouchable, 0, `form ${id} is on the named zero-touchable list`);
      continue;
    }
    const screen = mountRoP6Screen(form);
    assert.equal(screen.controls.length, t.shownTouchable, `form ${id} shown-touchable matches fixture`);
    assert.ok(screen.controls.length > 0, `form ${id} has at least one shown control`);
    // walk the roster until the REAL hit test gives a point that resolves to
    // its own control; that tap must activate (release-inside, type 3).
    let activated = null;
    for (const c of screen.controls) {
      const p = rop6FindTapPointFor(screen, c.offset);
      if (!p) continue;
      const out = screen.tap(p.x, p.y);
      if (out.activated) { activated = { offset: c.offset, out }; break; }
    }
    assert.ok(activated, `form ${id} (${String(screen.driver)}) activates under a real press+release`);
    // The activation IS a release-inside: the point fell within the control's
    // chain (isAreaInner) and the dispatch did not miss. The exact touchType
    // is 3 only when a handler slot consumed it (fire); a panel with no slot
    // bubbles/unhandled but is still a release-inside activation.
    assert.equal(activated.out.releasedInside, true, `form ${id} release landed inside the control`);
    assert.notEqual(activated.out.status, 'miss', `form ${id} did not miss`);
  }
});

test('the InGameMenu screen (real form 17) activates its five rows under real taps', () => {
  const ms = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16] }); // [p6-VPF] F2: rows tap ANCHORED
  assert.equal(ms.rows.length, 5, 'five 132x128 menu rows (id 30..34)');
  assert.deepEqual(ms.rows.map((r) => r.id16), [30, 31, 32, 33, 34], '[p6-VPF] F2: top-to-bottom ANCHORED order (mission first)');
  assert.deepEqual(ms.rows.map((r) => r.rect.y), [108, 240, 372, 504, 636], '[p6-VPF] F2: device row bands');
  assert.ok(ms.rows.every((r) => r.orderJoin === true), 'row<->menu pairing is an order-join, flagged');
  assert.deepEqual(ms.submenus ?? ROP6_INGAME_SUBMENUS.map((s) => s.formId), [18, 19, 20, 21, 22], '__Init creates them in that cited order @0x178db0..df8');
  for (const r of ms.rows) {
    const p = rop6FindTapPointFor(ms.screen, r.offset);
    assert.ok(p, `row @${r.offset} reachable`);
    const t = ms.tapMenu(p.x, p.y);
    assert.equal(t.hit, r.offset);
    assert.equal(t.activated, true, `row @${r.offset} release-inside activates`);
    assert.equal(t.menu.row, r.index);
    assert.equal(t.menu.orderJoin, true, 'the tap publishes the order-join candidate, not a proven mapping');
  }
  assert.throws(() => roP6InGameMenuRows(byId(2)), (e) => e.code === 'rop6-ui-not-ingamemenu-form');
  assert.throws(() => roP6InGameMenuRows(byId(17)), (e) => e.code === 'rop6-ui-menu-anchor-bytes-required', '[p6-VPF] F2: no bytes, no silent authored rows');
});

// ------------------------------------------------ P6-S op->form and QTE/talent
test('the minigame op->form join is settled from the Create call targets', () => {
  assert.deepEqual(Object.entries(ROP6_MINIGAME_OP_FORM).map(([o, f]) => [Number(o), f]),
    [[225, 8], [226, 9], [227, 10], [228, 11], [229, 11], [230, 11], [231, 12], [232, 13], [233, 42]]);
  assert.equal(rop6MinigameFormForOp(225), 8);
  assert.equal(rop6MinigameFormForOp(229), 11, 'op229 THEATER MiniGame_Keypad::CreateType2 -> form 11');
  assert.equal(rop6MinigameFormForOp(230), 11, 'op230 THEATER MiniGame_Keypad::Create(morse) -> form 11');
  assert.equal(rop6MinigameFormForOp(231), 12, 'op231 THEATER MiniGame_RollNumber::Create -> form 12');
  assert.equal(rop6MinigameFormForOp(232), 13, 'op232 THEATER MiniGame_DialLock::Create -> form 13');
  // P6-X contract: rop6MinigameFormForOp is a PURE LOOKUP, off-band returns null (never throws).
  assert.equal(rop6MinigameFormForOp(199), null, 'op199 is not a minigame create op -> null, not a throw');
  assert.equal(rop6MinigameFormForOp(undefined), null);
  // each maps to a real, mountable form; the keypad ships a 15-cell authored digit pad.
  for (const [op, fid] of Object.entries(ROP6_MINIGAME_OP_FORM)) {
    const form = byId(fid);
    assert.equal(form.formId, fid, `op${op} -> form ${fid} ships`);
  }
  const kp = mountRoP6Screen(byId(11)); // Keypad
  assert.equal(kp.controls.length, 15, 'MiniGame_Keypad form (op228) ships 15 authored touchable cells');
});

test('the QTE surface names five widget kinds and refuses the zone/verdict', () => {
  assert.deepEqual(Object.keys(ROP6_QTE_KINDS).map(Number), [135, 136, 137, 138, 139, 140, 141]);
  assert.equal(ROP6_QTE_KINDS[135].kind, 'rush');
  assert.equal(ROP6_QTE_KINDS[139].parks, false, 'Play_TabRush is SYNC (park byte 0, vm case 139)');
  assert.equal(ROP6_QTE_KINDS[140].kind, 'tabrush-node');
  const qs = roP6QteSurface(byId(36), { op: 137 });
  assert.equal(qs.kind.kind, 'timing');
  const p = rop6FindTapPointFor(qs.screen, 72); // the full-frame catch panel @72
  const out = qs.tap(p.x, p.y);
  assert.equal(out.activated, true, 'the QTE catcher activates on a real release-inside');
  assert.equal(out.qte.zone.refusal, 'rop6-ui-qte-zone-unresolved', 'hit-zone geometry is runtime, refused');
  assert.equal(out.qte.verdict.refusal, 'rop6-ui-qte-verdict-unresolved', 'the win rule is never auto-resolved');
});

test('P6-AD the talent surface resolves cells to handlers by NAME and publishes a pick under a real tap but never a verdict', () => {
  const ts = roP6TalentSurface(byId(23), { formBytes: blobs[22], infoBytes: UIINFO });
  assert.equal(ts.cells.length, 8, 'Talent ships 8 shown touchable cells');
  // P6-X: the SELECTION LANES are byte-settled (thunk args, the [this+0x275]
  // true/lie byte, the +0x38/+0x3c/+0x40 scp triple, the state<=2 poll).
  assert.equal(ts.selection.buttonArgs.yesBut0.lies, 0);
  assert.equal(ts.selection.buttonArgs.yesBut1.lies, 0);
  assert.equal(ts.selection.buttonArgs.noBut0.lies, 1);
  assert.equal(ts.selection.buttonArgs.noBut1.lies, 1);
  assert.match(ts.selection.scpPoll, /0x15a5f8/);
  // P6-AD: the cell->member->handler JOIN is SETTLED (refusal retired).
  assert.equal(ts.selection.cellIdJoin.settled, true);
  assert.ok(ts.selection.cellIdJoin.cite.includes('0x113150') && ts.selection.cellIdJoin.cite.includes('0x1127b8'), 'the join cites the binder lane');
  const yes = ts.answerCells.filter((r) => r.name === '_sgYesBut0' || r.name === '_sgYesBut1');
  assert.equal(yes.length, 2, 'yes cells 0/1 join');
  for (const row of [...yes, ...ts.answerCells.filter((r) => r.name.startsWith('_sgNoBut'))]) {
    assert.equal(row.rects.length >= 1, true, `joined blob rect for ${row.name}`);
    assert.ok(row.cite.includes('0x15b'), 'answer byte cite');
  }
  assert.equal(ts.answerCells.find((r) => r.name === '_sgNoBut1').answer, 1);
  const top = ts.cells[ts.cells.length - 1];
  const p = rop6FindTapPointFor(ts, top.offset);
  const out = ts.tap(p.x, p.y);
  assert.equal(out.activated, true, 'reverse-z: the last-drawn cell wins the tap');
  assert.equal(out.pick.offset, top.offset, 'the screen reports WHICH cell the finger hit');
  assert.ok(typeof out.join.name === 'string' && out.join.name.length > 0, 'the hit cell resolves to its blob name');
  assert.equal(out.verdict.refusal, 'rop6-ui-talent-verdict-unresolved', 'the pass/fail rule stays with P6-R');
  assert.ok(out.verdict.cite.includes('0x15a645') || out.verdict.cite.includes('0x15cdb1'), 'the refusal cites the state lane');
});

// --------------------------------------------- P6-X episode (chapter select) lane
function loadTables() {
  const bytes = fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'));
  return parseRoP6Tables(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), { decompress: (p) => decompressLzmaAlone(p) });
}
const TABLES = loadTables();
const EPISODE_FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-screens', 'openable.json'), 'utf8')).episode;

function episodeModel(epiStateOf, continueOf) {
  const sheet = TABLES.sheets.SET_15;
  return roP6EpisodeRowsModel({
    records: sheet.rows,
    count: sheet.count,
    textAt: (o) => getRoP6Text(TABLES, o),
    epiStateOf,
    continueOf,
  });
}

test('the SET_15 sheet is the shipped episode table: 24 rows x 0x1c, 6 mains + 18 specials, Hangul titles', () => {
  assert.equal(ROP6_EPISODE_SET, 15);
  assert.equal(ROP6_EPISODE_RECORD_SIZE, 0x1c, 'stride @0x18bcaa (adds r6,#0x1c)');
  const sheet = TABLES.sheets.SET_15;
  assert.equal(sheet.count, 24, 'GetXlsCount(0xf) @0x18bc62 reads this');
  assert.equal(sheet.stride, 0x1c);
  const model = episodeModel();
  assert.equal(model.rows.length, 24);
  assert.deepEqual(model.rows.filter((r) => r.type === 0).map((r) => r.index), [0, 1, 2, 3, 4, 5], 'u16@+0 == 0 -> the six main episodes');
  assert.equal(model.rows.every((r) => r.type !== 0 || r.group === -1), true, 'mains carry s16@+2 == -1 (@0x18bc84 gate skips them from the type-vector lane)');
  assert.equal(/[가-힣]/.test(model.rows[0].title), true, `"1부" title is Hangul: ${model.rows[0].title}`);
  assert.equal(model.rows[0].raw8, 247, 'main slot-8 raw value (never reinterpreted)');
  assert.equal(model.rows[6].raw8, 0xffffffff);
  assert.equal(model.rows[6].group, 0, 'the "경남 회합" special sits in group 0');
  // The fixture re-pin: the row lane is stable data, the census diffs it.
  assert.equal(EPISODE_FIXTURE.count, 24);
  assert.deepEqual(model.rows.map((r) => [r.index, r.type, r.group, r.raw8]), EPISODE_FIXTURE.rows.map((r) => [r.index, r.type, r.group, r.raw8]), 'fixture episode rows === real sheet');
  assert.deepEqual(EPISODE_FIXTURE.goalRows.map((r) => [r.index, r.goalIdx]), [[0, 0], [1, 41], [2, 127], [3, 167], [4, 194], [5, 233], [6, null], [7, null], [8, null], [9, null], [10, null], [11, null], [12, null], [13, null], [14, null], [15, null], [16, null], [17, null], [18, null], [19, null], [20, null], [21, null], [22, null], [23, null]], 'the fixture pins the row->goal bind too (SET_16 scan, not a sample)');
  assert.deepEqual(
    model.rows.map((r) => r.title),
    [
      '1부. 어떤 남자', '2부. 늪 속으로', '3부. 복수자들', '4부. 군상극', '5부. 큰 그림', '6부. 회색 도시로',
      '101.경남 회합', '102.선택된 남자', '103.개인적 만남', '201.1인자와 2인자', '202.양반의 우울', '203. 방황하는 밤',
      '301.두 남자의 생일', '302.어머니의 결의', '303.그날의 약속', '401.그녀의 결혼', '402.충실한 하루', '403.백석의 식탁',
      '501.기만적 유대', '502.분열하는 인연', '503.업화', '601.각자도생', '602.양지', '603.회도2 뒤풀이',
    ].map((t) => t.replace(/\s+$/, '')),
    'the 24 shipped titles, main-first (raw strings as the pool holds them)',
  );
});

test('fresh EpiState clears nothing; the op79 value-3 byte is what __Init decorates rows with (H7)', () => {
  const fresh = episodeModel();
  assert.equal(fresh.rows.every((r) => r.epiState === 0 && !r.cleared), true, 'fresh GS+0x32550 pool reads 0 (GetEpiState @0x152c89 guard)');
  const pool = new Uint8Array(24).fill(0);
  pool[0] = ROP6_EPI_STATE.cleared; // what SetSwitchClear writes @0x1485bc (r2=3)
  const m2 = episodeModel((i) => pool[i], (i) => i === 0);
  assert.equal(m2.rows[0].cleared, true, 'value 3 = the local chapter-clear bit');
  assert.equal(m2.rows[0].hasContinue, true, 'the state>=2 arm carries IsExistContinueFile @0x18bd1c');
  assert.equal(m2.rows[1].cleared, false);
  assert.match(m2.lane.clearWriter, /SetSwitchClear @0x1485a0/);
  assert.match(m2.lane.population, /LOCAL/, 'the population lane names its local sources');
  // the narrow server legs: start request + cash panels + unlock.
  assert.equal(m2.refusals.startRequest.refusal, 'rop6-ui-episode-start-report-not-modelled');
  assert.equal(m2.refusals.rowRect.refusal, 'rop6-ui-episode-row-rect-unresolved');
  assert.equal(m2.refusals.typeOverride.refusal, 'rop6-ui-episode-type-override-unresolved');
});

test('the EpisodeMenu screen (real form 28) mounts, activates a control, and publishes the local row model', () => {
  const em = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), episodeModel());
  assert.equal(em.formId, 28);
  assert.equal(em.driver, 'EpisodeMenu');
  assert.equal(em.controls.length, 31, 'shown touchable roster (fixture-pinned)');
  assert.equal(em.rows.length, 24);
  // a real tap inside the mission-list panel (the big (130,244,979,507) cell):
  const list = em.controls.find((c) => c.rect.w === 979 && c.rect.h === 507);
  assert.ok(list, 'the list-area panel ships in the shown roster');
  const p = rop6FindTapPointFor(em.screen, list.offset);
  assert.ok(p, 'the list-area cell resolves through the real hit-test');
  const out = em.tapEpisode(p.x, p.y);
  assert.equal(out.hit, list.offset);
  assert.equal(out.activated, true, 'release-inside activates the list area');
  assert.deepEqual(out.episode.mainRows, [0, 1, 2, 3, 4, 5], 'the tap publishes the LOCAL model lanes');
  assert.equal(out.episode.rowRect.refusal, 'rop6-ui-episode-row-rect-unresolved', 'the drawn-row rect join stays refused');
  assert.equal(out.episode.startRequest.refusal, 'rop6-ui-episode-start-report-not-modelled');
  assert.equal(out.episode.specialRows.length, 18);
  assert.throws(() => mountRoP6EpisodeScreen(byId(2), episodeModel()), (e) => e.code === 'rop6-ui-not-episode-form');
  assert.throws(() => mountRoP6EpisodeScreen(byId(28), {}), (e) => e.code === 'rop6-ui-not-episode-model');
});

/* ---------------------------------------------------------------------------
 * P6-AP ROUND (job rop6-ui3 section 1): the row->goal START lane.
 * ------------------------------------------------------------------------- */

function episodeModelWithGoals(epiStateOf, continueOf, extra = {}) {
  const sheet = TABLES.sheets.SET_15;
  const goals = TABLES.sheets.SET_16;
  return roP6EpisodeRowsModel({
    records: sheet.rows,
    count: sheet.count,
    textAt: (o) => getRoP6Text(TABLES, o),
    epiStateOf,
    continueOf,
    goalRecords: goals.rows,
    goalCount: goals.count,
    ...extra,
  });
}

test('the goal sheet is SET_16 and binds rows exactly like __Init @0x18bd50-@0x18bdd0 reads it', () => {
  assert.equal(ROP6_EPISODE_GOAL_SET, 16, 'enum 16 -> manager field +0x3c @0x17641c/@0x18bd56');
  assert.equal(ROP6_EPISODE_GOAL_RECORD_SIZE, 20, 'stride 20: add r3,r3,r3,lsl#2 + lsl#2 @0x176412/@0x17641e, /20 magic @0x188d4a');
  const goals = TABLES.sheets.SET_16;
  assert.equal(goals.count, 278, 'the shipped row count (GetXlsCount(0x10) @0x170802)');
  assert.equal(goals.stride, 20);
  const m = episodeModelWithGoals();
  // Static enumeration over the whole sheet (trap #6 - never sampled):
  const firsts = m.rows.filter((r) => r.goalIdx !== null).map((r) => r.goalIdx);
  assert.deepEqual(firsts, [0, 41, 127, 167, 194, 233], 'the six mains bind; specials (6..23) bind nothing');
  const lists = m.rows.filter((r) => r.goalIdx !== null).map((r) => r.goalList.length);
  assert.deepEqual(lists, [15, 28, 12, 10, 16, 13], 'main-list (s16@+4 == 0) record counts per episode, full scan');
  assert.equal(m.rows.filter((r) => r.goalIdx === null).length, 18, 'the 18 specials stay unbound offline');
  // Every bound index really carries (epi, type 0) in the bytes:
  const dv = new DataView(goals.rows.buffer, goals.rows.byteOffset, goals.rows.byteLength);
  for (const r of m.rows) {
    for (const j of r.goalList ?? []) {
      assert.equal(dv.getInt32(j * 20 + ROP6_EPISODE_GOAL_EPI_AT, true), r.index, 'row ' + j + ' names episode ' + r.index + ' @+0xc');
      assert.equal(dv.getInt16(j * 20 + ROP6_EPISODE_GOAL_TYPE_AT, true), 0, 'main-vector leg @0x18bdaa');
    }
    if (r.goalIdx === null) {
      const any = Array.from({ length: goals.count }, (_, j) => j)
        .filter((j) => dv.getInt32(j * 20 + 12, true) === r.index && dv.getInt16(j * 20 + 4, true) === 0);
      assert.equal(any.length, 0, 'row ' + r.index + ' truly has no type-0 binder');
    }
  }
  // The FIRST bound record is the prologue arm the play lane already runs.
  assert.equal(dv.getInt32(0 * 20 + ROP6_EPISODE_GOAL_FIRST_SCRIPT_AT, true), 1010, 'word+8 @0x176422 = the Map+0x18 arm');
});

/* ---------------------------------------------------------------------------
 * P6-AX ROUND (job rop6-ax §1): the SHOWN order is the ordinal sort, and the
 * list is clear-gated — the push order ui3 shipped is NOT what the device
 * lists (MainMissionCompare @0x18681c + the @0x18b0c2 skip).
 * ------------------------------------------------------------------------- */
test('the shown order is ascending s16@+0x10, NOT the push: the shipped ordinals are unique 0..93 in per-episode bands', () => {
  assert.equal(ROP6_EPISODE_GOAL_ORDINAL_AT, 16, 'the comparator reads ldrsh [rec,#0x10] @0x18681c');
  assert.equal(ROP6_EPISODE_GOAL_LABEL_AT, 0, 'the label pool offset feeds GetXlsString @0x1922ac @0x18b1ba');
  const m = episodeModelWithGoals();
  const allOrd = [];
  for (const r of m.rows) {
    if (r.goalIdx === null) {
      assert.deepEqual(r.missions, [], 'unbound episodes carry an empty mission list, never null-with-sheet');
      continue;
    }
    const ords = r.missions.map((x) => x.ordinal);
    allOrd.push(...ords);
    assert.deepEqual([...ords].sort((a, b) => a - b), ords, `episode ${r.index}: missions ascend by ordinal`);
    assert.deepEqual([...r.missions.map((x) => x.goalIdx)].sort((a, b) => a - b), [...r.goalList].sort((a, b) => a - b), `episode ${r.index}: same SET as the push, only reordered`);
    for (const x of r.missions) {
      assert.match(x.label, /[가-힣]/, `goal ${x.goalIdx} label is Hangul off the shipped pool: ${JSON.stringify(x.label)}`);
      assert.ok(Number.isInteger(x.firstScript) && x.firstScript > 0, `goal ${x.goalIdx} arms word+8 = ${x.firstScript}`);
    }
  }
  assert.equal(allOrd.length, 94, '94 type-0 records carry the ladder');
  assert.deepEqual([...allOrd].sort((a, b) => a - b), Array.from({ length: 94 }, (_, k) => k), 'ordinals are exactly 0..93 — the sort is total, no tie leg exists');
  // The push order ui3 shipped is WRONG on 5 of 6 episodes — pin the break:
  assert.notDeepEqual(m.rows[0].missions.map((x) => x.goalIdx), m.rows[0].goalList, 'episode 0 reorders (ordinal-first is goal 111, not goal 0)');
  assert.equal(m.rows[0].missions[0].goalIdx, 111, 'episode 0 lists goal 111 first (ordinal 0)');
  assert.deepEqual(m.rows[2].missions.map((x) => x.goalIdx), m.rows[2].goalList, 'episode 2 is the one push-sorted episode (ordinals already ascend)');
  assert.deepEqual(m.rows.map((r) => (r.missions ?? []).length), [15, 28, 12, 10, 16, 13, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'mission counts per episode, whole-sheet scan');
});

test('fresh lists NOTHING; earned clear-states list with the device item byte (2 iff goal == big-goal cache)', () => {
  const fresh = episodeModelWithGoals();
  assert.ok(fresh.rows.every((r) => (r.listedMissions ?? []).length === 0), 'fresh GS+0x31663 pool reads 0 — the device builds no rows (@0x18b0c2 beq skip)');
  assert.equal(fresh.rows[0].unlistedGoals.length, 15, 'episode 0 hides all 15 goals fresh');
  // Loaded progress: the first 8 ordinal missions of episode 1 read clear 1.
  // P6-AX §13: rows list only behind a STRUCT (EpiState != 0, tbh @0x18bd04),
  // so the fixture opens the 0..1 prefix (state 2 = opened @0x19a940) — the
  // device's own unlock order keeps a prefix, and struct positions then equal
  // episode rows (@0x18bda6 binds by position).
  const open01 = (e) => (e <= 1 ? 2 : 0);
  const listed = new Set(fresh.rows[1].missions.slice(0, 8).map((x) => x.goalIdx));
  const m = episodeModelWithGoals(open01, undefined, { clearStateOf: (g) => (listed.has(g) ? 1 : 0) });
  assert.deepEqual(m.rows[1].listedMissions.map((x) => x.goalIdx), fresh.rows[1].missions.slice(0, 8).map((x) => x.goalIdx), 'listed = ordinal order, packed from slot 0 (unlisted leave no gap)');
  assert.ok(m.rows[1].listedMissions.every((x) => x.itemState === 1), 'offline the big-goal cache is -1: every listed row is state 1 (@0x18b11c ite ne)');
  assert.equal(m.rows[1].unlistedGoals.length, 20);
  assert.equal(m.rows[0].listedMissions.length, 0, 'other episodes stay empty');
  // The state-2 leg (goal == [menu+0x250]): only a non--1 cache arms it,
  // and the cache loads only when s16@+0 == 1 (@0x18a29a -> @0x18ae58).
  const cur = m.rows[1].listedMissions[3].goalIdx;
  const m2 = episodeModelWithGoals(open01, (e) => e === 1, { clearStateOf: (g) => (listed.has(g) ? 1 : 0), bigGoalIdxOf: (e) => (e === 1 ? cur : -1) });
  assert.deepEqual(m2.rows[1].listedMissions.map((x) => x.itemState), [1, 1, 1, 2, 1, 1, 1, 1], 'item byte 2 marks the cached current goal (@0x18b11c-@0x18b122)');
  // The cache gate: the SAME big goal WITHOUT the continue file marks nothing.
  const m3 = episodeModelWithGoals(open01, undefined, { clearStateOf: (g) => (listed.has(g) ? 1 : 0), bigGoalIdxOf: (e) => (e === 1 ? cur : -1) });
  assert.ok(m3.rows[1].listedMissions.every((x) => x.itemState === 1), 'no continue file -> cache -1 (@0x18a2a6), the big goal does not mark');
});

test('P6-AX2: episode 1 cleared up to goal 102 with 41 armed-next lists exactly [120,101,102,41]; 42 (+8-next, clear 0) stays hidden', () => {
  const done = new Set([120, 101, 102]); // clear 2 = completed (op223 @0x14a658)
  const clearStateOf = (g) => (done.has(g) ? 2 : (g === 41 ? 1 : 0)); // 41 = armed-next (op220 @0x14a720)
  const open01 = (e) => (e <= 1 ? 2 : 0); // P6-AX §13: the 0..1 prefix must be STRUCTED (tbh @0x18bd04) for ep1's rows to list
  const m = episodeModelWithGoals(open01, (e) => e === 1, { clearStateOf, bigGoalIdxOf: (e) => (e === 1 ? 41 : -1) });
  const row = m.rows[1];
  assert.deepEqual(row.listedMissions.map((x) => x.goalIdx), [120, 101, 102, 41], 'ordinal order o15..o18; armed (1) lists alongside completed (2)');
  assert.deepEqual(row.listedMissions.map((x) => x.firstScript), [1052, 1040, 1041, 1024], 'real sheet +8 blocks');
  assert.deepEqual(row.listedMissions.map((x) => x.itemState), [1, 1, 1, 2], 'the armed-next is current (byte 2) with the continue file');
  assert.equal(row.unlistedGoals.length, 24);
  assert.ok(row.unlistedGoals.includes(42), 'goal 42 (block 1025, the +8-next of 41) has clear 0 and builds NO row — no sequential leg (@0x18b0c2 beq)');
  assert.ok(row.listedMissions.every((x) => /[가-힣]/.test(x.label)), 'listed labels are Hangul');
  // Without the continue file the same progress lists the same rows, all byte 1.
  const m2 = episodeModelWithGoals(open01, undefined, { clearStateOf, bigGoalIdxOf: (e) => (e === 1 ? 41 : -1) });
  assert.deepEqual(m2.rows[1].listedMissions.map((x) => x.goalIdx), [120, 101, 102, 41]);
  assert.ok(m2.rows[1].listedMissions.every((x) => x.itemState === 1), 'cache -1 without the file (@0x18a2a6)');
});

test('roP6EpisodeStartFromRow: the intent carries the engine pair; unbound rows refuse BY NAME and never throw', () => {
  const m = episodeModelWithGoals((e) => (e <= 1 ? 2 : 0)); // P6-AX §13: rows start only behind a struct (tbh @0x18bd04)
  const i0 = roP6EpisodeStartFromRow(m, 0);
  assert.deepEqual({ epiNum: i0.epiNum, goalIdx: i0.goalIdx }, { epiNum: 0, goalIdx: 0 });
  assert.match(i0.cite, /0x188d24/);
  for (const idx of [6, 9, 23]) {
    const r = roP6EpisodeStartFromRow(m, idx);
    assert.equal(r.refusal, 'rop6-ui-episode-row-no-bound-goal', 'special row ' + idx + ' refuses');
    assert.match(r.cite, /0x188d1[ac]/, 'the refusal cites the device return-without-write leg');
  }
  assert.equal(roP6EpisodeStartFromRow(m, 24).refusal, 'rop6-ui-episode-row-unknown:24', 'past the sheet: named, never guessed');
  assert.equal(roP6EpisodeStartFromRow(m, -1).refusal, 'rop6-ui-episode-row-unknown:-1');
  // Without the goal sheet the lane itself refuses (no silent emptiness):
  const m2 = roP6EpisodeStartFromRow(episodeModel(), 0);
  assert.equal(m2.refusal, 'rop6-ui-episode-goalsheet-absent');
});

test('roP6EpisodeStartApply calls session.startEpisode({epiNum, goalIdx}) - and a missing verb is a named refusal, never a throw', () => {
  assert.equal(ROP6_EPISODESTART_CONTRACT.verb, 'session.startEpisode');
  const m = episodeModelWithGoals((e) => (e <= 1 ? 2 : 0)); // P6-AX §13: structured prefix (tbh @0x18bd04)
  const calls = [];
  const a = roP6EpisodeStartApply({ startEpisode: (x) => { calls.push(x); return { epiNum: x.epiNum, goal: { goalIdx: x.goalIdx, firstScript: 1010 } }; } }, roP6EpisodeStartFromRow(m, 0));
  assert.deepEqual(calls, [{ epiNum: 0, goalIdx: 0 }], 'the session sees exactly the byte-proven pair');
  assert.equal(a.fired.goal.firstScript, 1010, 'the arm answer passes through untouched');
  const b = roP6EpisodeStartApply({}, roP6EpisodeStartFromRow(m, 1));
  assert.equal(b.refusal, 'rop6-ui-episode-start-verb-missing');
  assert.equal(b.fired, null);
  const c = roP6EpisodeStartApply(null, roP6EpisodeStartFromRow(m, 6)); // refused intent -> not fired
  assert.equal(c.fired, null);
  assert.equal(c.intent.refusal, 'rop6-ui-episode-row-no-bound-goal');
});

test('P6-AX: the mission-list geometry is the blob + the ScrollContainer math (viewport, rowH, twins, scroll window)', () => {
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), episodeModelWithGoals(), { formBytes: blobs[27], infoBytes: UIINFO, selected: 1 });
  // The viewport + row template resolve BY NAME and match the model constants.
  assert.deepEqual(mount.listAreaCell.rect, { x: 130, y: 244, w: 979, h: 507 }, 'm_pnlMissionListArea @0x1450 ([+0x1d0]+0x28 -> Init viewport)');
  assert.deepEqual(mount.itemCell.rect, { x: 130, y: 244, w: 979, h: 96 }, 'm_pnlMissionItem @0x1474 ([+0x1d4]+0x28 -> Init itemH)');
  assert.deepEqual(ROP6_MISSION_LIST.viewport, { x: 130, y: 244, w: 980, h: 508 });
  assert.equal(ROP6_MISSION_LIST.rowH, 96);
  assert.deepEqual(mount.startCell.rect, { x: 979, y: 249, w: 114, h: 85 }, 'm_pnlTouch_MissionItem_StartBtn @0x17ac — row 0, scroll 0, exactly');
  // Row 0's Start twin (model) == the template rect (blob): the offset join holds.
  const sc0 = rop6MissionScroll(8, 0);
  assert.deepEqual(rop6MissionTwinRect(rop6MissionRowRect(0, sc0), 'start'), { x: 980, y: 249, w: 114, h: 85 });
  assert.deepEqual(rop6MissionTwinRect(rop6MissionRowRect(0, sc0), 'detail'), { x: 864, y: 249, w: 114, h: 85 }, 'detail twin @0x178c offset (734,5)');
  // The visible-window math, verbatim (GetDrawItemIndex @0x19cd58 + SetMaxValue @0x19cd0c):
  assert.deepEqual(sc0, { first: 0, last: 5, y0: 0, max: 260, count: 8, scroll: 0 }, '8 rows: max = 8*96-508 = 260; last = (0+508)/96 = 5 (5 full + a 28 px sliver)');
  assert.deepEqual(rop6MissionScroll(8, 260), { first: 2, last: 7, y0: -68, max: 260, count: 8, scroll: 260 }, 'bottom: first = 260/96 = 2, y0 = 192-260');
  assert.deepEqual(rop6MissionScroll(8, 9999).scroll, 260, 'clamped to max (@0x19cfe0)');
  assert.deepEqual(rop6MissionScroll(8, -5).scroll, 0, 'clamped to 0 (@0x19cfe6)');
  assert.deepEqual(rop6MissionScroll(28, 0).max, 2180, 'episode 1 scrolls: 28*96-508');
  assert.deepEqual(rop6MissionScroll(0, 0), { first: 0, last: -1, y0: 0, max: 0, count: 0, scroll: 0 }, 'empty list: the last<first window draws nothing');
  // The exact-remainder -1 (@0x19cd8c-@0x19cd9c): span a multiple of 96 loses the phantom row.
  assert.equal(rop6MissionScroll(28, 148).last, 6, '(148+508)/96 = 6.83 -> 6');
  assert.equal(rop6MissionScroll(28, 244).last, 7, '(244+508)/96 = 7.83 -> 7');
  assert.equal(rop6MissionScroll(28, 52).last, 5, '(52+508)/96 = 5.83 -> 5');
  assert.deepEqual([rop6MissionScroll(28, 68).first, rop6MissionScroll(28, 68).last], [0, 5], '(68+508)/96 = 6 EXACT -> last = 6-1 = 5');
});

test('P6-AX: a tap on a listed row BELOW the first starts that row\'s goal; detail stashes; misses refuse by name', () => {
  const base = episodeModelWithGoals();
  const open01 = (e) => (e <= 1 ? 2 : 0); // P6-AX §13: structured prefix (tbh @0x18bd04)
  const listed = new Set(base.rows[1].missions.slice(0, 8).map((x) => x.goalIdx));
  const model = episodeModelWithGoals(open01, undefined, { clearStateOf: (g) => (listed.has(g) ? 1 : 0) });
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model, { formBytes: blobs[27], infoBytes: UIINFO, selected: 1 });
  const rows = mount.missionRows();
  assert.equal(rows.length, 6, 'scroll 0 shows slots 0..5 of 8');
  assert.equal(rows[0].goalIdx, model.rows[1].listedMissions[0].goalIdx, 'slot 0 = ordinal-first listed');
  // Slot 1 (BELOW the first): its Start twin starts that row's goal, not goal 0.
  const r1 = rows[1];
  const calls = [];
  const out = mount.tapMissionRow(r1.startTwin.x + 4, r1.startTwin.y + 4, { session: { startEpisode: (x) => { calls.push(x); return { epiNum: x.epiNum, goal: { goalIdx: x.goalIdx, firstScript: 1011 } }; } } });
  assert.equal(out.started, true);
  assert.equal(out.twin, 'start');
  assert.equal(out.slot, 1);
  assert.deepEqual({ epiNum: out.start.epiNum, goalIdx: out.start.goalIdx }, { epiNum: 1, goalIdx: r1.goalIdx });
  assert.equal(out.label, r1.label, 'the Hangul label rides the tap');
  assert.equal(calls.length, 1, 'the session saw exactly one startEpisode');
  assert.deepEqual(calls[0], { epiNum: 1, goalIdx: r1.goalIdx }, 'the session sees exactly the engine pair (+0x264/+0x268)');
  assert.match(out.start.cite, /0x188d50/, 'the tap cites the goal-index division');
  assert.equal(out.startResult.fired.goal.firstScript, 1011);
  // The Detail twin stashes, never calls the session.
  const det = mount.tapMissionRow(r1.detailTwin.x + 4, r1.detailTwin.y + 4, { session: { startEpisode: () => { throw new Error('detail must not start'); } } });
  assert.equal(det.twin, 'detail');
  assert.deepEqual(det.detail, { goalIdx: r1.goalIdx, ordinal: r1.ordinal, label: r1.label });
  assert.match(det.cite, /0x188c0a/, '[this+0x530] = item');
  assert.equal(calls.length, 1, 'no session call from the detail tap');
  // Row background (on the row, off the twins): the clones-only miss.
  const bg = mount.tapMissionRow(r1.rect.x + 400, r1.rect.y + 40, {});
  assert.equal(bg.refusal, 'rop6-ui-episode-row-background');
  assert.match(bg.cite, /0x188930/);
  // Past the listed rows but inside the viewport: the unlisted refusal names the hidden goals.
  const listed3 = new Set(base.rows[1].missions.slice(0, 3).map((x) => x.goalIdx));
  const model3 = episodeModelWithGoals(open01, undefined, { clearStateOf: (g) => (listed3.has(g) ? 1 : 0) });
  const mount3 = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model3, { formBytes: blobs[27], infoBytes: UIINFO, selected: 1 });
  assert.equal(mount3.missionRows().length, 3, '3 listed -> slots 0..2 drawn (last clamps to count-1 @0x19cda0)');
  const pastY = ROP6_MISSION_LIST.viewport.y + 3 * ROP6_MISSION_LIST.rowH + 10; // slot-3 area: inside the viewport (244..752), no row drawn
  const past = mount3.tapMissionRow(400, pastY, {});
  assert.equal(past.refusal, 'rop6-ui-episode-row-unlisted');
  assert.equal(past.unlistedGoals.length, 25);
  assert.match(past.cite, /0x18b0c2/);
  // Outside the viewport (130,244,980,508): hit-elsewhere, nothing fired.
  const far = mount.tapMissionRow(60, 60, {});
  assert.match(far.startRefusal, /^rop6-ui-episode-start-hit-elsewhere/);
  assert.equal(far.started, false);
  // An unbound episode (no type-0 records): the NULL-[item+8] refusal.
  const m9 = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model, { formBytes: blobs[27], infoBytes: UIINFO, selected: 9 });
  const out9 = m9.tapMissionRow(400, 300, {});
  assert.equal(out9.refusal, 'rop6-ui-episode-row-no-bound-goal');
  assert.match(out9.cite, /0x188d1c/);
});

test('P6-AX: scroll + drag move the window by the device clamp; a scrolled row tap starts its goal', () => {
  const base = episodeModelWithGoals();
  const listed = new Set(base.rows[1].missions.map((x) => x.goalIdx)); // all 28 listed
  const model = episodeModelWithGoals((e) => (e <= 1 ? 2 : 0), undefined, { clearStateOf: (g) => (listed.has(g) ? 1 : 0) }); // P6-AX §13: structured prefix (tbh @0x18bd04)
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model, { formBytes: blobs[27], infoBytes: UIINFO, selected: 1 });
  assert.equal(mount.missionScroll().max, 2180);
  assert.deepEqual(mount.missionRows().map((r) => r.slot), [0, 1, 2, 3, 4, 5]);
  const d1 = mount.dragMissionList(-500); // finger up 500 -> scroll +500 (port-rule delta, device clamp)
  assert.equal(d1.scroll, 500);
  assert.deepEqual(mount.missionRows().map((r) => r.slot), [5, 6, 7, 8, 9, 10], 'first = 500/96 = 5');
  assert.equal(mount.missionRows()[0].rect.y, 244 + (5 * 96 - 500), 'row y = 244 + y0 + (slot-first)*96 (@0x189414/@0x18946c)');
  const d2 = mount.dragMissionList(-99999);
  assert.equal(d2.scroll, 2180, 'the device clamp holds at the bottom');
  assert.ok(mount.missionRows().some((r) => r.slot === 27), 'the last row is reachable');
  const last = mount.missionRows().find((r) => r.slot === 27);
  const calls = [];
  const out = mount.tapMissionRow(last.startTwin.x + 4, last.startTwin.y + 4, { session: { startEpisode: (x) => { calls.push(x); return { ok: true }; } } });
  assert.equal(out.started, true);
  assert.equal(out.slot, 27);
  assert.deepEqual(calls.map((c) => [c.epiNum, c.goalIdx]), [[1, last.goalIdx]], 'the scrolled row starts ITS goal (ordinal-last of episode 1)');
  mount.dragMissionList(99999);
  assert.equal(mount.missionScroll().scroll, 0, 'the device clamp holds at the top');
});

test('P6-AX: the episode-level entries are intents (rects refused): new = goal -1, continue = the save-LOAD leg', () => {
  withStrictOriginalPolicy(() => {
    const model = episodeModelWithGoals((i) => (i === 1 ? 2 : 0), (i) => i === 1);
    const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model, { formBytes: blobs[27], infoBytes: UIINFO, selected: 1 });
    assert.equal(model.refusals.entryRect.refusal, 'rop6-ui-episode-entrybtn-rect-unresolved');
    const calls = [];
    const sess = { startEpisode: (x) => { calls.push(x); return { epiNum: x.epiNum, hubMap: 31 }; } };
    // P6-AX round 10: BOTH entries source [0x3b4] = the STRUCT position
    // (NewStart @0x1877fc/@0x187812, Continue @0x18723a/@0x187252) — ep1
    // alone sits at position 0, so epiNum 0 (the §14 ruling extends here; ROP6-B24 strict-original).
    const nw = mount.tapEpisodeEntry('new', { session: sess });
    assert.equal(nw.started, true);
    assert.deepEqual({ epiNum: nw.start.epiNum, goalIdx: nw.start.goalIdx }, { epiNum: 0, goalIdx: -1 }, 'the NewStart false leg: +0x264 = [0x3b4] = 0 @0x1877fc, +0x268 = -1 @0x18780e');
    assert.match(nw.start.cite, /0x18780e/);
    const ct = mount.tapEpisodeEntry('continue', { session: sess, hasContinueFile: true });
    assert.equal(ct.started, true);
    assert.deepEqual({ epiNum: ct.start.epiNum, goalIdx: ct.start.goalIdx }, { epiNum: 0, goalIdx: null }, 'mode 4 arms NO goal: StartGame(0,0,epi,-1) -> Load');
    assert.match(ct.start.cite, /0x187242/);
    assert.deepEqual(calls.map((c) => [c.epiNum, c.goalIdx]), [[0, -1], [0, null]]);
    // No continue file: the device shows NewStart instead — named, never fired.
    const nof = mount.tapEpisodeEntry('continue', { session: sess });
    assert.equal(nof.started, false);
    assert.equal(nof.refusal, 'rop6-ui-episode-entry-no-continue-file');
    assert.equal(calls.length, 2);
    assert.throws(() => mount.tapEpisodeEntry('boss-rush', {}), (e) => e.code === 'rop6-ui-episode-entry', 'unknown entries throw the named error');
  });
});

test('P6-AX: MainMenu continue (form 25) taps the shipped cell and resumes the SAVE\'s episode through the LOAD leg', () => {
  assert.equal(ROP6_MAINMENU_FORM, 25, 'cBaseFormMainMenu (idWord 0x940050)');
  assert.equal(ROP6_MAINMENU_CONTINUE_CELL, 'm_pnlTouch_ContinueBtn');
  const mm = mountRoP6MainMenuScreen(byId(ROP6_MAINMENU_FORM), { formBytes: blobs[24], infoBytes: UIINFO });
  assert.deepEqual(mm.continueCell.rect, { x: 0, y: 151, w: 261, h: 88 }, 'the shipped touch cell @0xefc');
  const calls = [];
  const out = mm.tapContinue(100, 180, { session: { startEpisode: (x) => { calls.push(x); return { epiNum: x.epiNum, hubMap: 31 }; } }, continueEpi: 1 });
  assert.equal(out.activated, true, 'release-inside on the real hit-test');
  assert.equal(out.started, true);
  assert.deepEqual({ epiNum: out.start.epiNum, goalIdx: out.start.goalIdx }, { epiNum: 1, goalIdx: null }, 'the save\'s episode, no goal arm (b1 == 0 skips @0x1777c4)');
  assert.match(out.start.cite, /0x19107c/);
  assert.deepEqual(calls, [{ epiNum: 1, goalIdx: null }], 'the session sees exactly {epiNum, goalIdx:null} (the LOAD lane)');
  // No save: nothing to resume (fresh [GS+6] = -1) — named, never fired.
  const nosave = mm.tapContinue(100, 180, { session: { startEpisode: () => { throw new Error('must not fire'); } } });
  assert.equal(nosave.refusal, 'rop6-ui-continue-no-save');
  assert.equal(nosave.started, false);
  // Outside the cell: hit-elsewhere.
  const far = mm.tapContinue(640, 700, {});
  assert.match(far.startRefusal, /^rop6-ui-mainmenu-continue-hit-elsewhere/);
  assert.throws(() => mountRoP6MainMenuScreen(byId(28), {}), (e) => e.code === 'rop6-ui-not-mainmenu-form');
  const noBytes = mountRoP6MainMenuScreen(byId(ROP6_MAINMENU_FORM), {});
  assert.equal(noBytes.tapContinue(100, 180, {}).refusal, 'rop6-ui-mainmenu-continue-cells-absent');
});

test('P6-AX: the [InGameMenu+0x1dc] child join is settled — mode -> submenu Create + base offset, pure-virtual base', () => {
  assert.deepEqual(ROP6_INGAMEMENU_CHILD_JOIN.map((j) => [j.mode, j.driver, j.formId]), [[0, 'MissionMenu', 18], [1, 'SummaryMenu', 19], [2, 'CharacterMenu', 20], [3, 'CollectionMenu', 21], [4, 'OptionMenu', 22]], 'active child = [0x1c8+mode*4] @0x178b8a, modes 0..4');
  assert.deepEqual(ROP6_INGAMEMENU_CHILD_JOIN.map((j) => j.baseOff), [0x114, 0x190, 0x1fc, 0x2a0, 0x2b8], 'the InGameMenuChild base-subobject offsets (add @0x178db6/@0x178dc6/@0x178dd8/@0x178de6/@0x178dfe)');
  assert.deepEqual(ROP6_INGAMEMENU_CHILD_JOIN.map((j) => j.storeAt), [0x178dba, 0x178dca, 0x178ddc, 0x178df4, 0x178e08], 'the [0x1c8..0x1d8] stores');
  assert.match(ROP6_INGAMEMENU_CHILD_JOIN[3].cite, /0x178dec/, 'the Collection NULL-skip leg is recorded');
});

// ------------------------------------------------------- P6-X keypad digit lane
// The canonical live lane: roP6MinigameSpec decodes the Create args and
// createRoP6Minigame owns the engine rule; two intro ticks reach input mode 0.
function keypadCreateArgs(win = 101, lose = 99) {
  const args = new Uint8Array(12);
  const dv = new DataView(args.buffer);
  dv.setInt16(4, win, true);
  dv.setInt16(6, lose, true);
  return args;
}
function liveKeypad(op, keyText) {
  const spec = roP6MinigameSpec(op, keypadCreateArgs(), { keyText });
  const mg = createRoP6Minigame(spec);
  mg.state.tick();
  mg.state.tick();
  return { spec, mg, state: mg.state };
}

test('the keypad key->digit join is settled: 12 engine keys -> chars, 1..6 answer guard, append/back rules byte-faithful', () => {
  assert.equal(rop6MinigameFormForOp(228), 11);
  assert.equal(ROP6_MINIGAME_OP_FORM[228], 11);
  assert.equal(ROP6_KEYPAD_CHAR_IDS, '0123456789*#', 'KEYPAD_CHARS (minigame.js) + the ctor table @0x1a91b6/@0x1a9252-0x1a9290');
  assert.deepEqual(ROP6_KEYPAD_CELL_JOIN.map((k) => k.char), [...ROP6_KEYPAD_CHAR_IDS]);
  assert.deepEqual(ROP6_KEYPAD_CELL_JOIN.map((k) => k.key), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  // the engine __Init guard (len-1)<=5 refuses a 7-digit answer; the spec drops
  // the key with the SetDead(1) reason @0x1ff622-@0x1ff626.
  const bad = createRoP6Minigame(roP6MinigameSpec(228, keypadCreateArgs(), { keyText: '1234567' }));
  assert.match(bad.state.refused, /key len 7.*SetDead/);
  const empty = createRoP6Minigame(roP6MinigameSpec(228, keypadCreateArgs(), { keyText: '' }));
  assert.match(empty.state.refused, /keypad key unresolved|key len 0/, 'len 0 fails the guard too: subs #1 -> 0xffffffff, UNSIGNED bhi');
  assert.equal(roP6MinigameSpec(228, keypadCreateArgs(), { keyText: '123456' }).keyTextWhy, undefined, '6 digits is the maximum accepted');
  const { state: kp } = liveKeypad(228, '12ab');
  assert.equal(kp.key, '12ab');
  assert.equal(kp.mode, 0, 'two intro ticks leave T input mode 0');
  // press rules: key>11 refused like @0x1a9370; only digits append
  assert.equal(kp.digit(12).accepted, false, 'key > 0xb handled with no input @0x1a9370');
  assert.equal(kp.digit(1).accepted, true);
  kp.digit(2);
  kp.digit(10); // '*'
  kp.digit(11); // '#'
  assert.equal(kp.read().input.join(''), '12*#');
  assert.equal(kp.read().inputLen, 4, '[this+0x1e0] count');
  const overflow = kp.digit(5);
  assert.equal(overflow.accepted, false, 'full pad: PlayUISoundFx, nothing written @0x1a93c0');
  assert.equal(kp.read().input.join(''), '12*#', 'a rejected press changes nothing');
  // back pops @0x1a9418-0x1a9486
  assert.equal(kp.back().accepted, true);
  assert.equal(kp.read().input.join(''), '12*');
  while (kp.read().inputLen > 0) kp.back();
  assert.equal(kp.back().accepted, false, 'empty back is the engine no-op @0x1a9462');
  // ENTER runs the canonical byte compare: a mismatch LOSES @0x1ff216.
  const e = kp.enter();
  assert.equal(e.judged, true);
  assert.equal(e.won, false, 'byte-exact full compare (@0x1ff1d8-@0x1ff1e8) is the rule');
  // the cell join: name -> engine key -> the same digit lane.
  assert.equal(roP6KeypadCellKey('m_pnlTouch_Key0').key, 0);
  assert.equal(roP6KeypadCellKey('m_pnlTouch_KeyStar').char, '*');
  assert.equal(roP6KeypadCellKey('not-a-cell'), null, 'unknown names are a miss, never a guess');
  assert.deepEqual(ROP6_KEYPAD_EXTRA_JOIN.map((r) => [r.name, r.action]), [['m_pnlTouch_KeyBack', 'back'], ['m_pnlTouch_KeyEnter', 'enter'], ['m_sgCancelBtn', 'cancel']]);
  const { state: kp2 } = liveKeypad(228, '1234');
  const pc = kp2.digit(roP6KeypadCellKey('m_pnlTouch_Key0').key);
  assert.equal(pc.accepted, true, 'Key0 joins to engine key 0 (@0x1a8e28 bind, [control+0x30]=0)');
  assert.equal(kp2.read().input.join(''), '0', 'the joined char is the ctor table entry');
  assert.equal(kp2.back().accepted, true);
  const ee = kp2.enter();
  assert.equal(ee.judged, true, 'the named Enter cell still runs the canonical compare');
  assert.equal(ee.won, false, 'an empty pad cannot match a 4-digit key');
});

test('PG6-29 keypad Type-2 and Morse modes enforce per-mode length caps and skin metadata', () => {
  assert.deepEqual([228, 229, 230].map((op) => ROP6_MINIGAME_OP_FORM[op]), [11, 11, 11]);
  const type2Spec = roP6MinigameSpec(229, keypadCreateArgs(), { keyText: '82871061101' });
  assert.equal(type2Spec.variant, 'type2');
  assert.equal(type2Spec.keyTextWhy, undefined, 'Type-2 bypasses the 1..6 length cap (@T 0x1ff7d0)');
  const { state: longType2 } = liveKeypad(229, '82871061101');
  assert.equal(longType2.variant, 'type2');
  assert.equal(longType2.key.length, 11);
  for (const ch of '82871061101') assert.equal(longType2.digit(ch === '*' ? 10 : ch === '#' ? 11 : Number(ch)).accepted, true);
  assert.equal(longType2.read().input.join(''), '82871061101');
  const morseSpec = roP6MinigameSpec(230, keypadCreateArgs(), { keyText: '1234567' });
  assert.match(morseSpec.keyTextWhy, /key len 7/);
  const morseBad = createRoP6Minigame(morseSpec);
  assert.match(morseBad.state.refused, /SetDead/);
  const { state: morseOk } = liveKeypad(230, '1358');
  assert.equal(morseOk.variant, 'morse');
  assert.equal(morseOk.keypadBool, true, 'T230 bool=TRUE selects the Morse skin @0x1ff604');
  assert.equal(ROP6_MORSE_SET, 877, 'SetSprite(877,0) @0x1ff7a0');
  assert.equal(morseOk.read().key, '1358');
});

test('the keypad form (real blob) mounts with 15 shown cells and the canonical model consumes the joined digit', () => {
  const screen = mountRoP6Screen(byId(11));
  assert.equal(screen.controls.length, 15);
  const { state: kp } = liveKeypad(228, '1234');
  // walk to the first cell the REAL hit-test resolves at its own rect
  let tap = null;
  for (const c of screen.controls) {
    const p = rop6FindTapPointFor(screen, c.offset);
    if (!p) continue;
    tap = screen.tap(p.x, p.y);
    if (tap.activated) break;
  }
  assert.ok(tap && tap.activated, 'the pad activates a cell under a real press+release');
  // the cell -> key join means a RESOLVED cell name reaches the canonical model.
  const els = rop6UiFormElements(blobs[10], UIINFO, byId(11));
  const byOff = new Map(els.map((e) => [e.offset, e.name]));
  const hitName = byOff.get(tap.hit) ?? null;
  const cell = hitName === null ? null : roP6KeypadCellKey(hitName);
  if (cell !== null) {
    assert.equal(kp.digit(cell.key).accepted, true, `${hitName} reaches the digit lane through the join`);
    assert.equal(kp.read().input[0], cell.char);
  } else {
    assert.ok(hitName !== null, 'the hit offset maps to a named form element');
  }
  const m3 = kp.digit(3);
  assert.equal(m3.accepted, true);
  assert.equal(kp.read().input.at(-1), '3');
});

// -------------------------------------------------------------- composability
test('roP6DialogueSurface composes a real block into a single paint/touch state', () => {
  const { sess } = driveUntil(5010, (s, st, evs) => {
    if (evs.some((e) => e.k === 'print' && e.text) || (st.waits && st.waits.includes('text'))) return { stop: true, value: 1 };
    return null;
  });
  const surf = roP6DialogueSurface(sess, { talkForm: byId(2) });
  assert.ok(surf.talk, 'a talk line laid out');
  assert.match(surf.advance.offset !== undefined ? String(surf.advance.offset) : String(surf.advance.refusal), /836|talk/, 'the advance target resolved or named-refused');
  assert.ok(['talk', 'idle', 'popup'].includes(surf.mode), `mode ${surf.mode}`);
});

test('a refusal is always a named error and a bad mount/bad count never crash a caller', () => {
  assert.throws(() => mountRoP6Screen(null), (e) => e.code === 'rop6-ui-bad-form');
  assert.throws(() => roP6ChoiceModel({ answers: [{}, {}, {}, {}], open: true }), (e) => e.code === 'rop6-ui-choice-too-many');
  assert.equal(rop6ShownIdWord({ idWord: 0xc001 }) & 0x8000, 0, 'shown clears bit15');
  assert.equal(rop6ScreenControls(byId(7)).length >= 1, true, 'CommonEvent shows a full-screen control');
  assert.equal(rop6UiError('probe', 'x').code, 'rop6-ui-probe');
});

// ------------------------------------------------- P6-AM the real catalogue
/** costume.png through the P6-AM parser — the staged record files, byte-exact. */
const COSTUME_DIR = path.join(here, '..', 'public', 'assets6', 'blobs', 'costume.png');
function loadCostumeCatalog() {
  const info = new Uint8Array(fs.readFileSync(path.join(COSTUME_DIR, '0.bin')));
  const records = [];
  for (let k = 0; k < 28; k += 1) records.push(new Uint8Array(fs.readFileSync(path.join(COSTUME_DIR, `1_${k}.bin`))));
  return { info, records, cat: parseRoP6CostumeCatalog({ info, records }) };
}

test('P6-AM: the costume.png DataManager parser walks EVERY shipped record to exact EOF (fixture deep)', () => {
  const { info, records, cat } = loadCostumeCatalog();
  const fix = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop6-screens', 'costume-catalog.json'), 'utf8'));
  // provenance: the fixture was generated from THESE bytes
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  assert.equal(sha(info), fix.sha256['0.bin'], 'info bytes equal the fixture sha');
  records.forEach((b, k) => assert.equal(sha(b), fix.sha256[`1_${k}.bin`], `record ${k} bytes equal the fixture sha`));
  // every model, not a sample: deep-equal rows/layers/anims against the fixture
  const stripped = JSON.parse(JSON.stringify(cat.models));
  let revTotal = 0;
  for (const m of stripped) for (const pt of m.parts) for (const c of pt.costumes) for (const mm of c.matches) { revTotal += mm.revs.length; delete mm.revs; }
  assert.equal(revTotal, 212, 'every rev (frame-reversal) record was walked, not counted blind');
  assert.deepEqual(stripped, fix.models, 'all 28 parsed models match the fixture');
  assert.deepEqual(cat.models.map((m) => `${m.index}:${m.uid}:${m.streamEnd}/${m.recLen}`), fix.models.map((m) => `${m.index}:${m.uid}:${m.streamEnd}/${m.recLen}`));
  for (const m of cat.models) assert.equal(m.streamEnd, m.recLen, `model ${m.index} walked to EOF`);
  // census — the numbers AM-costume.md and the module header quote
  const cen = roP6CostumeCensus(cat);
  assert.equal(cen.models, 28);
  assert.equal(cen.sharedModels, 1, 'exactly one model with uid -1 (the shared 1_0 record)');
  assert.equal(cen.chars, 27, '27 character models: uids 0..24 plus 30,31');
  assert.equal(cen.poolInChars, 25, 'InitCosBuyableData @0x151f88 seeds 10000/400 = 25 chars; uids 30/31 read locked (pool guard)');
  assert.equal(cen.layers, 59);
  assert.equal(cen.parts, 56, 'exactly 2 parts per model — the head/body band (slotPerChar @0x151ede)');
  assert.equal(cen.costumes, 140);
  assert.equal(cen.listedCostumes, 138, '2 rows carry flag==1 and are dropped by @0x1441a0 — both on uid 8');
  assert.equal(cen.hiddenCostumes, 2);
  assert.equal(cen.matches, 150);
  assert.equal(cen.revs, 212);
  assert.equal(cen.anims, 336);
  assert.equal(cen.animNodes, 736);
  assert.equal(cen.eofExact, 28, 'every record walks to its own byte length — no padding lane');
  assert.equal(cen.negRowArt, 6, 'the shared model\'s 6 rows carry rowSet = -1 (LoadImgSet @0x1a0060 leg -> no art)');
  assert.equal(cen.distinctRowSets, 134);
  assert.ok(cen.rowSets.every((s) => s >= 0 && s < 1940), 'every real row set is a shipped image-set id (< manifest counts.imageSets 1940)');
  assert.deepEqual(cen.namesDecode, { part: 56, costume: 140, bad: 0 }, 'every name resolved from the pool at info+8');
  assert.deepEqual(cen.uids, fix.census.uids);
  // names: Hangul present, ZERO U+FFFD across all 196
  const allNames = [];
  for (const m of cat.models) {
    for (const p of m.parts) {
      allNames.push(cat.nameOf(p.nameOff));
      for (const c of p.costumes) allNames.push(cat.nameOf(c.nameOff));
    }
  }
  assert.equal(allNames.length, 196);
  assert.ok(!allNames.some((n) => n === null || n.includes('\uFFFD')), 'no replacement chars in the catalogue pool');
  const hangul = allNames.join('').split('').filter((ch) => ch >= '\uAC00' && ch <= '\uD7A3').length;
  assert.ok(hangul > 400, `the pool is real Korean (${hangul} syllables)`);
  assert.deepEqual(roP6CostumeRows(cat, cat.modelForUid(0), 0).map((r) => `${r.idx}:${r.name}:${r.set}/${r.cut}`), [
    '0:삐친 머리:661/0', '1:붕대 착용:960/0', '2:올백 머리:954/0', '3:젖은 머리:972/0', '4:반올림 부상:1916/0',
  ], 'character 0 head rows — names, art sets and cuts straight from the bytes');
  // refusal contract
  assert.ok(Object.keys(cat.refusals).every((k) => cat.refusals[k].refusal.startsWith('rop6-costume-')));
});

test('P6-AM: the costume screen paints its rows from the REAL staged art and a row tap equips', async () => {
  const { cat } = loadCostumeCatalog();
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(here, '..', 'public', 'assets6', rel))),
    manifest: JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets6', 'manifest.json'), 'utf8')),
  });
  const store = createRoP6CostumeStore({ charCount: 2, theater: false });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog: cat });
  const list0 = cs.listing(0);
  assert.equal(list0.catalog.refusal, null, 'the catalogue refusal is RETIRED');
  assert.equal(list0.rows.length, 5);
  assert.deepEqual(list0.rows.map((r) => r.name), ['삐친 머리', '붕대 착용', '올백 머리', '젖은 머리', '반올림 부상']);
  assert.deepEqual(list0.rows.map((r) => r.art.set), [661, 960, 954, 972, 1916]);
  assert.deepEqual(list0.rows.map((r) => r.owned), [false, false, false, false, false], 'fresh store pool is 0 (createRoP6CostumeStore does not run InitCosBuyableData @0x151f88; the device seeds raw 2 = owned)');
  // The 2-bit pool seeds raw 2 (owned) — owned means >1 @0x15210a. Fresh store
  // has state 0 EVERYWHERE (createRoP6CostumeStore does not run
  // InitCosBuyableData seeding); seed it the way the host lane would.
  const plan = cs.artPlan(0);
  assert.equal(plan.rows.length, 4, 'window = floor(677/162) = 4 rows side by side (SetItemSize fed the art WIDTH @0x184b86)');
  assert.deepEqual(plan.rows.map((r) => r.rect.x), [532, 694, 856, 1018], 'PG6-07: anchored bands tile from x=532,y=144');
  // FRESH pool (uiState 3): every row takes the engine's locked leg — the FIXED
  // pair set 100 / cut 6 (@0x184b60-@0x184b6c), NOT the costume art.
  const lockedPlan = cs.artPlan(0);
  assert.deepEqual(lockedPlan.rows.map((r) => r.art), [0, 1, 2, 3].map(() => ({ set: 100, cut: 6, locked: true })), 'the itete NE/EQ legs: uiState 3 -> (100, 6)');
  const lockedPaint = await cs.paintRows(0, (s, i) => loader.loadImage(s, i));
  assert.deepEqual(lockedPaint.painted.map((r) => r.art && r.art.set), [100, 100, 100, 100]);
  assert.ok(lockedPaint.painted.every((r) => r.art.opaquePx > 1000), 'the locked icon is real art too (162x162)');
  // row-select taps (@0x182eb0 type-0xa leg -> __Proc_SelectedCostumeSlot):
  // band 2 (x = 856..1018), fresh store -> raw 0 -> locked, never writes.
  const t0 = cs.tapCostume(937, 232);
  assert.equal(t0.hit, 2312, 'the real hit-test routes the point to the head band');
  assert.equal(t0.economy.action, 'locked');
  assert.equal(store.wear[0], 0);
  // Host lane grants rows 0..3 (the device seeds 2 via InitCosBuyableData @0x151f88):
  // the SAME bands now paint the costume's own (rowSet, rowCut) pairs.
  for (const idx of [0, 1, 2, 3]) store.setCosBuyState(0, 0, idx, 2);
  const painted = await cs.paintRows(0, (s, i) => loader.loadImage(s, i));
  assert.equal(painted.painted.length, 4);
  assert.deepEqual(painted.painted.map((r) => r.art.set), [661, 960, 954, 972], 'granted rows flip from the locked icon to their real costume art');
  for (const p of painted.painted) {
    assert.equal(p.art.w, 162);
    assert.equal(p.art.h, 162);
    assert.ok(p.art.opaquePx > 1000, `${p.name}: ${p.art.opaquePx} non-transparent destination px of the real art`);
  }
  assert.equal(new Set(painted.painted.map((p) => p.art.set)).size, 4, 'four DIFFERENT real art sets painted');
  // pixels themselves: row 0 vs row 1 differ at sampled positions (set 661/0 vs 960/0)
  const a = await loader.loadImage(661, 0);
  const b = await loader.loadImage(960, 0);
  const px = (img, x, y) => { const o = (y * img.w + x) * 4; return Array.from(img.rgba.subarray(o, o + 4)); };
  assert.notDeepEqual(px(a, 81, 81), px(b, 81, 81), 'sampled centre pixels differ per row');
  const l173 = await loader.loadImage(100, 6);
  assert.notDeepEqual(px(a, 81, 81), px(l173, 81, 81), 'the locked icon differs from the costume art — the equip visibly CHANGES the row');
  // grant row idx 2 (raw 2 = owned; the seed/base state @0x151fd8) -> equip
  store.setCosBuyState(0, 0, 2, 2);
  const t1 = cs.tapCostume(937, 232);
  assert.equal(t1.economy.action, 'equip');
  assert.equal(t1.economy.idx, 2);
  assert.equal(t1.economy.name, '올백 머리');
  assert.equal(store.wear[0], 2, 'SetCosData mode 0 @0x1520ac wrote the wear lane');
  // raw 1 -> buy-question with the server refusal, never a throw and never a grant
  store.setCosBuyState(0, 0, 3, 1);
  const t2 = cs.tapCostume(1099, 232);
  assert.equal(t2.economy.action, 'buy-question');
  assert.equal(t2.economy.refusal, 'rop6-ui-cos-buy-is-server-verdict');
  assert.equal(store.wear[0], 2, 'the buy leg never equips');
  // arrows scroll the WINDOW one item (Prev @0x19e548 / Next @0x19e560)
  const np = rop6FindTapPointFor(cs.screen, 8136);
  const t3 = cs.tapCostume(np.x, np.y);
  assert.equal(t3.economy.action, 'scroll');
  assert.equal(t3.economy.dir, 'next');
  assert.equal(cs.windowStart(0), 1);
  store.setCosBuyState(0, 0, 4, 2);
  const t4 = await cs.paintRows(0, (s, i) => loader.loadImage(s, i));
  assert.deepEqual(t4.painted.map((p) => p.art && p.art.set), [960, 954, 972, 1916], 'the window slid one row right: rows 1..4 painted');
  assert.equal(t4.painted[3].name, '반올림 부상');
  // the character body plan follows the equipped costume (match records):
  // model uid 0 layer 1 belongs to part 0; its set is 176 once '올백 머리' (idx 2) wears.
  const before = cs.characterLayerPlan().layers.find((l) => l.layer === 1);
  assert.equal(before.costumeIdx, 2);
  assert.equal(before.set, 176, 'GetLayerMatchedImageSetIndex(costume 2, layer 1) = 176 (@0x143356/@0x143378 walk)');
  store.setCosBuyState(0, 0, 0, 2); // default '삐친 머리' is owned too (raw 2)
  store.setCosData(0, 0, 0, 0); // @0x15210a gate passes -> wear back to 0
  const after = cs.characterLayerPlan().layers.find((l) => l.layer === 1);
  assert.equal(after.costumeIdx, 0);
  assert.equal(after.set, 173, 'costume 0 matches layer 1 -> set 173 — the plan CHANGED with the equip');
  // base sets and anchors are the layer record's own bytes (model 1: 153/(0,0))
  assert.deepEqual(cs.characterLayerPlan().layers.map((l) => [l.baseSet, l.anchorX, l.anchorY]), [[153, 0, 0], [154, 0, 0]], 'layer records: body-layer base set 153, head-layer base set 154, anchors (0,0) — model 1_1 bytes');
});

test('P6-AM: state mapping and the no-catalog fallback keep their contracts (never a throw)', () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((raw) => [raw, roP6CosUiState(raw, false), roP6CosUiState(raw, true)]),
    [[0, 3, 3], [1, 2, 2], [2, 0, 1], [3, 0, 0]],
    '@0x1849b4-@0x184af4: raw 0 -> 3 locked, raw 1 -> 2 buy, raw 2 -> 1 when current else 0, raw 3 -> 0 — all equippable <=1 iff raw > 1 (the @0x15210a gate)',
  );
  const store = createRoP6CostumeStore({ charCount: 1 });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0 }); // no catalog
  const l = cs.listing(0);
  assert.equal(l.catalog.refusal, 'rop6-ui-cos-catalog-undecoded', 'without a catalog the gap stays NAMED (the parser ships)');
  assert.equal(l.rows.length, 200);
  assert.ok(cs.artPlan(0).refusal);
  assert.equal(cs.characterLayerPlan().refusal, 'rop6-ui-cos-catalog-undecoded');
  // a catalog that has no model for this char degrades to the fallback, never throws
  const { cat } = loadCostumeCatalog();
  const cs2 = mountRoP6CostumeScreen(byId(20), { store: createRoP6CostumeStore({ charCount: 40 }), charIndex: 99, catalog: cat });
  assert.equal(cs2.catalogModel, null, 'uid 99 has no shipped model');
  assert.equal(cs2.listing(0).catalog.refusal, 'rop6-ui-cos-catalog-undecoded', 'falls back honestly');
  // walk a parse error BY NAME — a truncated record raises the named walk error
  const { info, records } = loadCostumeCatalog();
  const trunc = records.map((r) => r.slice());
  trunc[3] = trunc[3].subarray(0, trunc[3].length - 40);
  assert.throws(() => parseRoP6CostumeCatalog({ info, records: trunc }), (e) => e.code === 'rop6-costume-walk' && /model 3/.test(e.message));
  // and the shared model (uid -1) lists nothing crashy: 6 rows, art null
  const shared = cat.modelForUid(-1);
  assert.equal(shared, null, 'modelForUid keys the uid map only (record +8 >= 0, @0x144c2a blt skip)');
  const m0 = cat.models[0];
  assert.equal(m0.uid, -1);
  assert.equal(m0.parts[0].costumes.length, 4);
  assert.equal(m0.parts[0].costumes[0].rowSet, 0xffffffff);
});

/* ---------------------------------------------------------------------------
 * P6-AP ROUND (job rop6-ui3 sections 2/3): the in-game menu close leg and the
 * talent form's FINGER, both re-derived from ProcTouchEventImpl @0x1bc734.
 * ------------------------------------------------------------------------- */

test('P6-AP: the talent finger descends the z-stack — the _pnlTAll overlay RUNS FIRST (drag lane) and the ANSWER lands on the panel route below it', () => {
  const surf = roP6TalentSurface(byId(23), { formBytes: blobs[22], infoBytes: UIINFO });
  const f = surf.finger(-201, 392); // inside _pnlTYesBut0/1 (-311..-91, 302..482)
  assert.equal(f.refusal, undefined);
  assert.ok(f.stack.length >= 2, 'the point holds the two stacked YES cells');
  assert.equal(f.stack[0].name, '_pnlTYesBut1', 'the front YES cell is the LAST-built one (regIndex 48); _pnlTAll (0..1281) does not cover a negative-x point');
  assert.deepEqual(f.runsFirst, [], 'no bound handler runs above the front panel here');
  assert.equal(f.land.via, '_sgYesBut1', '...and routes THROUGH the [el+0x38] link to the paired SpriteGroup (@0x1bc698)');
  assert.equal(f.land.answer, 0, 'the verdict BYTE lives on that sprite OnAction body (movs r1,#0 @0x15b445)');
  assert.equal(f.cite.impl, 'cflUiPanel::ProcTouchEventImpl @0x1bc734');
  assert.match(f.cite.linkedRoute, /@0x1bc698/);
  assert.match(f.cite.onActionFire, /@0x1bc66e/);
  assert.match(f.cite.pumpNote, /0x1b8310/, 'P6-AX: the pump rule is settled — self impl, then the PARENT chain, first nonzero wins');
  assert.match(f.cite.pumpNote, /NO sibling walk/, 'P6-AX: siblings are never tried — the chain is the hit element, then its ancestors');
  // NO cells resolve to answer 1:
  const f2 = surf.finger(187, 391);
  assert.equal(f2.land.name, '_pnlTNoBut1');
  assert.equal(f2.land.answer, 1);
  assert.deepEqual(f2.runsFirst.map((r) => r.name), ['_pnlTAll'], 'the candidate chain lists the overlay first (regIndex 75 runs IF shown-hit), NoBut1 at 48 as the conditional land, TText/NoBut0 deeper');
  assert.ok(f2.stack.some((c) => c.name === '_pnlTText'), '_pnlTText (regIndex 42) is in the stack — it would run before the cells if the overlay were absent');
  // And the REAL tap now reports the landing below the overlay it hit:
  const tap = surf.tap(180, 391);
  assert.equal(tap.activated, true);
  assert.equal(tap.hit, 0x124c, 'reverse-z still names the overlay as the hit');
  assert.equal(tap.join.name, '_pnlTAll', 'the hit join stays the overlay OnKeypress bind');
  assert.ok(tap.answer, 'the route adds the device landing BELOW the overlay');
  assert.equal(tap.answer.name, '_pnlTNoBut1');
  assert.equal(tap.answer.answer, 1);
  assert.equal(tap.answer.refusal, undefined, 'no auto-win: only the BYTE is published, never a verdict');
  assert.equal(tap.verdict.refusal, 'rop6-ui-talent-verdict-unresolved');
  // A point with no answer under it lands nowhere (never invented):
  const f3 = surf.finger(640, 700);
  assert.equal(f3.land, null);
  // Without the blob bytes the route refuses by name:
  const bare = roP6TalentSurface(byId(23));
  assert.equal(bare.finger(187, 391).refusal, 'rop6-ui-talent-finger-needs-blob');
  assert.ok(ROP6_TALENT_FINGER_ROUTE.swallowGate.includes('0x1bc740'));
});

test('P6-AP: the in-game menu close leg — a real tap publishes the intent and calls session.closeIngameMenu; a missing verb is a NAMED refusal, never a throw', () => {
  const menu = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16] }); // [p6-VPF] F2 ANCHORED
  assert.ok(menu.cancel, 'the Cancel cell (m_pnlTouch_CancelBtn @0x9d4, id16 29) resolves');
  assert.equal(menu.cancel.id16, 29);
  // Authored z: Save/Load cover the Cancel band IN THE BYTES — the
  // diagnostics stack still holds it (P6-AZ: the DEVICE hides the twins,
  // so the runtime hit below is direct).
  const st = menu.stackAt(60, 50);
  assert.ok(st.some((c) => c.offset === menu.cancel.offset), 'the authored stack holds the Cancel panel under Save/Load');
  assert.ok(st[0].offset !== menu.cancel.offset, 'the top of the authored stack is NOT cancel (Save/Load drawn later)');
  // P6-AZ: (60,50) sits inside the Option row band too (mode Touch is
  // sticky-visible once shown — history the port does not keep), so the
  // exact-Cancel probe uses (60,2): inside Cancel (y 0..106) but above the
  // ANCHORED rows (mission starts at y 108 [p6-VPF] F2) — history-free.
  const calls = [];
  const out = menu.tapClose(60, 2, { session: { closeIngameMenu: (a) => { calls.push(a); return { scene: 'ingame', accepted: true }; } } });
  assert.equal(out.hit, menu.cancel.offset, 'P6-AZ EXACT: the Save/Load twins are device-hidden (Init Show 0 @0x178c9a/@0x178ca6), so the tap hits Cancel DIRECTLY — no stack walk');
  assert.equal(out.activated, true, 'a real release-inside activated the Cancel band itself');
  assert.equal(out.closing, true, 'the Cancel band took the route');
  assert.equal(out.close.via, 'session.closeIngameMenu');
  assert.match(out.close.cite, /@0x178475/);
  assert.match(out.close.cite, /@0x15e13d/, 'the scene leg IngameGame::IngameClose is cited');
  assert.deepEqual(calls.length, 1);
  assert.equal(out.closeResult.closed.accepted, true);
  // The play-lane verb is NOT shipped yet (round brief: agree by name, call
  // through the session and say so): the refusal must be named and total.
  const miss = menu.tapClose(60, 2, { session: {} });
  assert.equal(miss.closeResult.refusal, 'rop6-ui-ingamemenu-close-verb-missing');
  assert.equal(miss.closeResult.closed, null);
  assert.equal(roP6InGameMenuCloseApply(null).refusal, 'rop6-ui-ingamemenu-close-verb-missing');
  // A far tap: named elsewhere, nothing closed.
  const far = menu.tapClose(640, 700, { session: { closeIngameMenu: () => ({}) } });
  assert.equal(far.closing, false);
  assert.match(far.closeRefusal, /^rop6-ui-ingamemenu-close-hit-elsewhere/);
  assert.equal(ROP6_INGAMEMENU_CLOSE.verb, 'session.closeIngameMenu');
  assert.match(ROP6_INGAMEMENU_CLOSE.modeSwitch, /0x15e140/);
  // [P6-C26] the corrected close contract: Cancel drives CloseCheck, not IngameClose.
  assert.match(ROP6_INGAMEMENU_CLOSE.correction, /0x1c9f8c/);
  // The row taps still OPEN submenus (the five cells, order-join flagged):
  // [p6-VPF] F2: ANCHORED order — mission @0x9f4 is row 0 (top), option
  // @0xa74 is row 4 (bottom).
  const pTop = rop6FindTapPointFor(menu, 2548);
  const pBot = rop6FindTapPointFor(menu, 2676);
  assert.ok(pTop && pBot, 'the top and bottom row cells resolve through the real hit-test');
  const row = menu.tapMenu(pTop.x, pTop.y);
  assert.equal(row.activated, true);
  assert.equal(row.menu.row, 0, 'row 0 = m_pnlTouch_MissionBtn @0x9f4 (anchored y-ascending first)');
  assert.equal(row.menu.orderJoin, true);
  const rowLow = menu.tapMenu(pBot.x, pBot.y);
  assert.equal(rowLow.menu.row, 4, 'the bottom cell is row 4 (m_pnlTouch_OptionBtn @0xa74)');
});

test('P6-AZ: the in-game menu per-mode Show sets — five 24-byte records join mode to blob cells', () => {
  assert.equal(ROP6_INGAMEMENU_MODE_SHOW.length, 5);
  const form17 = byId(17);
  const byOffset = new Map();
  const walk = (c) => { byOffset.set(c.offset, c); for (const k of c.children) walk(k); };
  for (const c of form17.children) walk(c);
  for (const m of ROP6_INGAMEMENU_MODE_SHOW) {
    const touch = byOffset.get(m.touchOffset);
    assert.ok(touch, `mode ${m.mode} touch @0x${m.touchOffset.toString(16)} exists in the blob`);
    assert.equal(touch.id16, m.touchId16, `mode ${m.mode} touch id16`);
    assert.equal(touch.idWord & 0x8000, 0, `mode ${m.mode} touch authored-visible`);
  }
  // The byte rule + steady sets are cited, not computed:
  assert.match(ROP6_INGAMEMENU_MODE_SHOW[0].available, /0x1bc/);
  assert.match(ROP6_INGAMEMENU_STEADY.saveLoad, /0x178c9a/);
  // [P6-C26] the Cancel twin is driven by its linked sprite (idWord bit22,
  // ChangeState T @0x246c68): not "always shown" (the P6-C26 Unicorn run and
  // the linked-twin test below prove the hide legs).
  assert.match(ROP6_INGAMEMENU_STEADY.cancel, /bit22/);
  assert.match(ROP6_INGAMEMENU_STEADY.cancel, /0x246c68/);
  assert.match(ROP6_INGAMEMENU_STEADY.saveLoad, /RE-SHOWN/);
  // Save/Load twins take NO hit in the history-free runtime view (tapMenu
  // keeps the __Init state; tapLive models the device re-show):
  const menu = mountRoP6MenuScreen(form17, { formBytes: blobs[16] }); // [p6-VPF] F2 ANCHORED
  const savePt = { x: 1223, y: 60 }; // [p6-VPF] F2: inside the ANCHORED Save twin (1163,0,120,120)
  const t = menu.tapMenu(savePt.x, savePt.y);
  assert.ok(t.hit !== 0xa94 && t.hit !== 0xab4, 'no tap resolves to the hidden Save/Load twins');
});

test('P6-AZ: the talent member join — 76 contiguous members match form 23 blob names exactly', () => {
  assert.equal(ROP6_TALENT_MEMBERS.length, 76);
  for (let i = 0; i < 76; i += 1) {
    assert.equal(ROP6_TALENT_MEMBERS[i].member, 0xa4 + i * 4, `member ${i} contiguous (+0xa4..+0x1d0)`);
  }
  const els = rop6UiFormElements(blobs[22], UIINFO, byId(23));
  const blobNames = new Set(els.map((e) => e.name));
  assert.equal(blobNames.size, 76, 'form 23 ships exactly 76 named elements');
  for (const m of ROP6_TALENT_MEMBERS) {
    assert.ok(blobNames.has(m.name), `member +0x${m.member.toString(16)} ${m.name} is a blob element`);
    assert.ok(Number.isInteger(m.lookupSite) && m.lookupSite >= 0x12b034 && m.lookupSite < 0x12d314, `lookup site @0x${m.lookupSite.toString(16)} inside OnConstruct`);
  }
  // The answer cells join through the same members:
  for (const off of [0x108, 0x144, 0x110, 0x148]) {
    assert.ok(ROP6_TALENT_MEMBERS.some((m) => m.member === off), `answer sprite member +0x${off.toString(16)} joined`);
  }
});

test('P6-AZ: the talent per-stage Show sets — 20 states, TAll iff 0/8, answer pair iff 7', () => {
  assert.equal(ROP6_TALENT_STATE_SHOW.length, 20);
  const byState = new Map(ROP6_TALENT_STATE_SHOW.map((r) => [r.state, r]));
  for (let s = 0; s < 20; s += 1) assert.ok(byState.has(s), `state ${s} has a row`);
  // TAll head rule: shown iff new==0 or new==8 (@0x15b5f2-@0x15b60a).
  for (let s = 0; s < 20; s += 1) {
    assert.equal(byState.get(s).tall, (s === 0 || s === 8) ? 1 : 0, `state ${s} TAll`);
  }
  // Leg sharing from the tbh @0x15b614: 6/8, 4/16, 1/13/14/18.
  assert.equal(byState.get(8).leg, byState.get(6).leg);
  assert.equal(byState.get(16).leg, byState.get(4).leg);
  assert.equal(byState.get(13).leg, byState.get(1).leg);
  assert.equal(byState.get(7).answerPair, true, 'only state 7 shows the [0x25c]/[0x260] pair');
  assert.ok(!ROP6_TALENT_STATE_SHOW.some((r) => r.state !== 7 && r.answerPair), 'no other state claims the pair');
  // The AX §3 correction: state 5 = StopVoice only (no Show).
  assert.deepEqual(byState.get(5).show, []);
  assert.deepEqual(byState.get(5).hide, []);
  assert.match(byState.get(5).helper, /StopVoice/);
  assert.match(byState.get(10).helper, /NO Show/, 'SetAttack has no Show effect (@0x15ac58 data-only)');
});

test('P6-AZ: staged talent finger — overlay iff 0/8, answer land iff 7, unstaged unchanged', () => {
  const surf = roP6TalentSurface(byId(23), { formBytes: blobs[22], infoBytes: UIINFO });
  // Unstaged: the candidate chain (existing behaviour, unchanged).
  const f0 = surf.finger(180, 391);
  assert.equal(f0.land.name, '_pnlTNoBut1');
  assert.deepEqual(f0.runsFirst.map((r) => r.name), ['_pnlTAll']);
  assert.equal(f0.talentStage, undefined);
  // Stage 7 (answer): overlay hidden, pair lands.
  const f7 = surf.finger(180, 391, { talentStage: 7 });
  assert.equal(f7.talentStage, 7);
  assert.equal(f7.stageLeg, '0x15b6fe');
  assert.deepEqual(f7.runsFirst, [], 'TAll hidden at stage 7 (head rule new==7)');
  assert.equal(f7.land.name, '_pnlTNoBut1', 'the pair is shown by stage 7');
  assert.match(f7.stageNote, /H-AZ2/, 'no pair bit — either pair may land');
  // Stage 4 (backgrounds): overlay hidden, pair hidden (no history).
  const f4 = surf.finger(180, 391, { talentStage: 4 });
  assert.deepEqual(f4.runsFirst, []);
  assert.equal(f4.land, null);
  assert.match(f4.stageNote, /stage 7 was visited earlier/);
  // Stage 8 (text + overlay): overlay shown, pair hidden.
  const f8 = surf.finger(180, 391, { talentStage: 8 });
  assert.deepEqual(f8.runsFirst.map((r) => r.name), ['_pnlTAll'], 'TAll shown at stage 8');
  assert.equal(f8.land, null);
  // Stage 0 (title + overlay): same shape as 8.
  const fs0 = surf.finger(180, 391, { talentStage: 0 });
  assert.deepEqual(fs0.runsFirst.map((r) => r.name), ['_pnlTAll']);
  assert.equal(fs0.land, null);
  // Out-of-range stage: ignored (unstaged chain, never a throw).
  const fb = surf.finger(180, 391, { talentStage: 99 });
  assert.equal(fb.land.name, '_pnlTNoBut1');
  assert.equal(fb.talentStage, undefined);
  const fn = surf.finger(180, 391, { talentStage: 'x' });
  assert.equal(fn.land.name, '_pnlTNoBut1');
});

test('P6-AZ D1: the SetSelect pair bit — stage-7 land follows the live pair (But0 vs But1)', () => {
  // The pair table joins the shown sprites to their touch panels:
  assert.equal(ROP6_TALENT_PAIR.length, 2);
  assert.deepEqual(ROP6_TALENT_PAIR[0].spriteMembers, [0x108, 0x110]);
  assert.deepEqual(ROP6_TALENT_PAIR[0].panels, ['_pnlTYesBut0', '_pnlTNoBut0']);
  assert.deepEqual(ROP6_TALENT_PAIR[1].spriteMembers, [0x144, 0x148]);
  assert.deepEqual(ROP6_TALENT_PAIR[1].panels, ['_pnlTYesBut1', '_pnlTNoBut1']);
  const surf = roP6TalentSurface(byId(23), { formBytes: blobs[22], infoBytes: UIINFO });
  // The pairs coincide geometrically (No (78,302,220,180) both) — the bit,
  // not the coordinate, selects. (180,391) is the No band, (-200,391) Yes.
  const n1 = surf.finger(180, 391, { talentStage: 7, talentPair: 1 });
  assert.equal(n1.talentPair, 1);
  assert.equal(n1.land.name, '_pnlTNoBut1');
  assert.equal(n1.land.answer, 1);
  const n0 = surf.finger(180, 391, { talentStage: 7, talentPair: 0 });
  assert.equal(n0.talentPair, 0);
  assert.equal(n0.land.name, '_pnlTNoBut0', 'pair 0 skips the idle But1 band and lands But0');
  assert.equal(n0.land.answer, 1);
  const y1 = surf.finger(-200, 391, { talentStage: 7, talentPair: 1 });
  assert.equal(y1.land.name, '_pnlTYesBut1');
  assert.equal(y1.land.answer, 0);
  const y0 = surf.finger(-200, 391, { talentStage: 7, talentPair: 0 });
  assert.equal(y0.land.name, '_pnlTYesBut0');
  // cbz semantics: any nonzero byte selects But1; non-integer ignored.
  const nz = surf.finger(180, 391, { talentStage: 7, talentPair: 2 });
  assert.equal(nz.talentPair, 1);
  assert.equal(nz.land.name, '_pnlTNoBut1');
  const ni = surf.finger(180, 391, { talentStage: 7, talentPair: 'x' });
  assert.equal(ni.talentPair, undefined);
  assert.equal(ni.land.name, '_pnlTNoBut1', 'no pair bit — z-first candidate');
  // Outside both bands with a pair bit: nowhere (never invented).
  const off = surf.finger(640, 700, { talentStage: 7, talentPair: 0 });
  assert.equal(off.land, null);
  assert.match(off.stageNote, /lands nowhere/);
});

test('P6-AZ: episode entry touch rects — anchored twins hit by coordinate, visibility flagged', () => {
  assert.equal(ROP6_EPISODE_ENTRY_RECTS.new.offset, 0x1030);
  assert.equal(ROP6_EPISODE_ENTRY_RECTS.continue.offset, 0x1050);
  // The anchored form-28 cascade places both entry twins strictly on-screen:
  const els = rop6UiFormElements(blobs[27], UIINFO, byId(28));
  const adj = rop6AdjustFormTree(byId(28), blobs[27]);
  for (const kind of ['new', 'continue']) {
    const want = ROP6_EPISODE_ENTRY_RECTS[kind];
    const got = els.find((e) => e.name === want.name);
    assert.ok(got, `${want.name} is a blob element`);
    assert.equal(got.offset, want.offset);
    const a = adj.get(got.offset);
    assert.deepEqual([a.x, a.y, a.w, a.h], [want.rect.x, want.rect.y, want.rect.w, want.rect.h], `${kind} rect anchored`);
  }
  // Coordinate hits (centres of the two anchored bands):
  const hn = rop6EpisodeEntryHit(641, 361); // inside NewStart (497,300,289,123)
  assert.equal(hn.entry, 'new');
  assert.equal(hn.id16, 59);
  assert.equal(hn.visibility, 'rop6-ui-episode-entry-visibility-unmapped');
  const hc = rop6EpisodeEntryHit(642, 465); // inside Continue (493,418,299,95)
  assert.equal(hc.entry, 'continue');
  assert.equal(hc.id16, 60);
  assert.equal(rop6EpisodeEntryHit(640, 700), null, 'far point hits no entry');
  // The anchored bands overlap on y 418..422 — ChildHitTest LAST->FIRST puts Continue (@0x1050) above NewStart (@0x1030):
  assert.equal(rop6EpisodeEntryHit(641, 417).entry, 'new', 'y 417: NewStart only');
  assert.equal(rop6EpisodeEntryHit(641, 420).entry, 'continue', 'y 420: overlap, Continue LAST->FIRST');
  assert.equal(rop6EpisodeEntryHit(641, 423).entry, 'continue', 'y 423: NewStart exclusive end, Continue only');
  assert.equal(rop6EpisodeEntryHit(641, 513), null, 'y 513: Continue exclusive end, nothing');
});

test('P6-HUB G1: episode close twin — anchored rect, hit, and disjoint from entry twins', () => {
  assert.equal(ROP6_EP_CLOSE.offset, 0xef0);
  assert.deepEqual(ROP6_EP_CLOSE.rect, { x: 0, y: 0, w: 139, h: 139 });
  const els = rop6UiFormElements(blobs[27], UIINFO, byId(28));
  const got = els.find((e) => e.name === 'm_pnlTouch_CloseBtn');
  assert.ok(got, 'm_pnlTouch_CloseBtn is a blob element');
  assert.equal(got.offset, 0xef0);
  assert.deepEqual([got.rect.x, got.rect.y, got.rect.w, got.rect.h], [0, 0, 139, 139], 'close rect = binder geometry (no zoom bias at the origin)');
  // Anchored entry twins (497,300 / 493,418) are completely disjoint from CloseBtn (0,0,139,139):
  assert.equal(rop6EpisodeEntryHit(69, 69), null, '(69,69) hits no entry');
  assert.ok(rop6EpCloseHit(69, 69), '(69,69) hits the close twin cleanly');
  assert.equal(rop6EpCloseHit(641, 361), null, 'entry-new center does not hit close');
  assert.equal(rop6EpisodeEntryHit(641, 361).entry, 'new', '(641,361) hits entry-new cleanly');
  assert.equal(rop6EpCloseHit(640, 700), null, 'far point hits no close');
});

// ------------------------------------------- P6-AX surface router (round 9)
function routerDeps(extra = {}) {
  return { forms: (id) => byId(id), tables: TABLES, ...extra };
}

test('the mode router reaches mission/summary/costume/collection/options from real form-17 row taps', () => {
  const menu = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16] }); // [p6-VPF] F2 ANCHORED
  assert.equal(menu.rows.length, 5, 'five 132x128 row cells');
  const want = [
    { row: 0, formId: 18, driver: 'MissionMenu' },
    { row: 1, formId: 19, driver: 'SummaryMenu' },
    { row: 2, formId: 20, driver: 'CharacterMenu' },
    { row: 3, formId: 21, driver: 'CollectionMenu' },
    { row: 4, formId: 22, driver: 'OptionMenu' },
  ];
  for (const w of want) {
    const r = menu.rows[w.row];
    const cx = r.rect.x + (r.rect.w >> 1);
    const cy = r.rect.y + (r.rect.h >> 1);
    const tap = menu.tapMenu(cx, cy);
    assert.equal(tap.menu.row, w.row, `row ${w.row} tap resolves (order join)`);
    assert.equal(tap.activated, true);
  }
  // Mode 0 mission (H-CD3): no loop deps -> the adapter names them, still mounts.
  const m0 = menu.openMode(0, routerDeps());
  assert.equal(m0.formId, 18);
  assert.equal(m0.driver, 'MissionMenu');
  assert.equal(m0.orderJoin, true);
  assert.equal(m0.cite, ROP6_INGAMEMENU_CHILD_JOIN[0].cite);
  assert.equal(typeof m0.badge, 'number', 'live badge published for the mode-0 UpdateCnt slot (@0x178e80)');
  assert.ok(m0.refused.length > 0, 'missing loop getters refuse by name');
  assert.deepEqual(m0.screen.tap(577, 547), { intent: 'mission-hint-tap', scroll: m0.screen.scroll.scroll, released: [] }, 'hint-area tap, no drag -> no-op with intent');
  // Mode 0 unavailable when Create [0x1bc] != 0. [P6-C26] the mount's saved
  // createArg wins over deps, so the gate is exercised through a createArg-1 mount.
  const m0x = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16], createArg: 1 }).openMode(0, routerDeps());
  assert.equal(m0x.refusal, 'rop6-ui-ingamemenu-mode0-unavailable');
  // Mode 1 summary embedded (H-CB4): pool missing -> refusal; wired -> embedded.
  const m1x = menu.openMode(1, routerDeps());
  assert.equal(m1x.refusal, 'rop6-ui-router-summary-pool-missing');
  const pool = new Uint8Array(63);
  pool[0] = 0x80; // node 0 unlocked (MSB-first @0x1501aa)
  const m1 = menu.openMode(1, routerDeps({ pool, maxEpi: 1 }));
  assert.equal(m1.formId, 19);
  assert.equal(m1.screen.mode, 'embedded');
  assert.equal(m1.screen.tabCount(), 2, 'clamp(maxEpi+1,0,6) @0x157982-8e');
  assert.equal(m1.screen.tap(1231, 197).kind, 'tab', 'bookmark tab tap switches (appear opens the last tab @0x1578a2-8dc)');
  assert.equal(m1.screen.tap(60, 50).to, 'parent', 'embedded close returns to the parent');
  // Mode 2 costume (existing screen).
  const m2 = menu.openMode(2, routerDeps());
  assert.equal(m2.formId, 20);
  assert.ok(!m2.screen.listing(0).rows[0].art, 'no catalog -> fallback rows without art (chrome-only shape)');
  // [p6-J2] with the loop's costume catalogue the menu rows carry the
  // device's strip art (shipped costume.png bytes, 28 models).
  const cdir = path.join(A6, 'blobs', 'costume.png');
  const crecords = [];
  for (let k = 0; k < 28; k += 1) crecords.push(new Uint8Array(fs.readFileSync(path.join(cdir, `1_${k}.bin`))));
  const ccatalog = parseRoP6CostumeCatalog({ info: new Uint8Array(fs.readFileSync(path.join(cdir, '0.bin'))), records: crecords });
  assert.ok(ccatalog.models.length > 0, 'catalogue parses models from shipped bytes');
  const m2c = menu.openMode(2, routerDeps({ costume: { wear: [0, 0], buy: [-1, -1], charCount: 1, catalog: ccatalog } }));
  assert.equal(m2c.formId, 20);
  const m2rows0 = m2c.screen.listing(0).rows;
  assert.ok(m2rows0.length > 0 && Number.isInteger(m2rows0[0].art.set), 'catalogue rows carry integer strip-art sets');
  assert.equal(m2rows0[0].owned, true, 'menu store seeds costume 0 owned (InitCosBuyableData phase 2 @0x151fdc-806)');
  const m2plan = planRoP6CostumePaint(m2c.screen);
  assert.ok(m2plan.ops.some((o) => o.t === 'strip'), 'strip-art ops emitted for the catalogued rows');
  // Mode 3 collection (H-CC1): honest-zero switches -> fresh screen.
  const m3 = menu.openMode(3, routerDeps());
  assert.equal(m3.formId, 21);
  assert.equal(m3.screen.tapMode(165, 187).key, 'ending', 'mode rail tap switches (anchored Form 21 left rail x=158,y=182; CheckClose 6 @0x191084)');
  assert.equal(m3.screen.tapCancel(70, 45).kind, 'cancel');
  // Mode 4 options (H-CE1): option9 missing -> refusal; fresh 9B -> ingame.
  const m4x = menu.openMode(4, routerDeps());
  assert.equal(m4x.refusal, 'rop6-ui-router-option9-missing');
  const fresh9 = Uint8Array.from([1, 1, 0, 1, 50, 60, 100, 0, 0]); // InitOptionEv @0x153260
  const m4 = menu.openMode(4, routerDeps({ option9: fresh9 }));
  assert.equal(m4.formId, 22);
  assert.equal(m4.screen.mode, 'ingame');
  // Bad rows throw (programmer fault); missing tables/forms refuse.
  assert.throws(() => menu.openMode(5, routerDeps()), (e) => e.code === 'rop6-ui-bad-ingamemenu-mode');
  assert.equal(menu.openMode(3, {}).refusal, 'rop6-ui-router-tables-missing');
  assert.equal(menu.openMode(3, { tables: TABLES }).refusal, 'rop6-ui-router-form-missing');
});

test('H-CE1: the option mount resolves shipped strings and drives intents off real taps', () => {
  const fresh9 = Uint8Array.from([1, 1, 0, 1, 50, 60, 100, 0, 0]);
  const o = mountRoP6OptionScreen(byId(22), { tables: TABLES, option9: fresh9, mode: 'ingame' });
  assert.equal(o.strings.tab.length, 4);
  assert.ok(o.strings.tab.every((s) => /[가-힣]/.test(s)), 'tab titles are shipped Hangul');
  assert.equal(o.strings.soundZero, 'OFF', 'SET_07[+0xf4] @0x17cbfc');
  assert.ok(o.strings.exit.length > 0, 'exit confirm text SET_07[+0x120]');
  o.tap(400, 40); // sound tab
  const vol = o.tap(900, 250).intents; // bgm R: value 5 -> 6
  assert.ok(vol.some((i) => i.type === 'option-volumes' && i.bgm === 60), 'volume = value*10 (5 -> 6 -> 60)');
  assert.ok(vol.some((i) => i.type === 'option-sample' && i.id === 446), 'row sample SET_03 60 = id 446');
  const exit = o.tap(750, 690).intents; // MainMenuBtn (711..992 x 655..743)
  assert.equal(exit[0].type, 'option-popup-open');
  assert.equal(exit[0].kind, 'exit-main', 'ShowPopup_OnlyText @0x18f980 called @0x17969c');
  assert.equal(exit[0].text, o.strings.exit);
  const dismissed = o.answerPopup(false);
  assert.equal(dismissed[0].type, 'option-popup-dismissed');
  assert.throws(() => mountRoP6OptionScreen(byId(21), { tables: TABLES, option9: fresh9 }), (e) => e.code === 'rop6-ui-not-option-form');
});

test('H-CA1: the popup host mounts once and runs show/step/tap/back/close with the per-mode origin', () => {
  const host = createRoP6PopupHost({ form: byId(3), formBytes: blobs[2], infoBytes: UIINFO });
  assert.equal(host.formId, 3);
  assert.equal(host.dimAlpha, 0x50, 'FillAlphaRect alpha @0x18e062 (host paints it screen-fixed)');
  const pop = host.show({ kind: 'only', text: 'test', short: 1 });
  assert.deepEqual(pop.origin, { x: 640, y: 384 }, 'modes 0/1/2/4 centre the main cluster (CA §8)');
  for (let i = 0; i < 10; i += 1) host.step(pop);
  assert.equal(pop.phase, 'shown', 'fade +10/tick to 100 (@0x18de3e-@0x18de4e)');
  const yes = pop.hits.find((h) => h.button === 'yes');
  assert.ok(yes, 'short 1 = YesNo buttons');
  assert.deepEqual([yes.x + (yes.w >> 1), yes.y + (yes.h >> 1)], [477, 524], 'Yes = authored (-294,100,262,81) + cluster origin (640,384)');
  const no = pop.hits.find((h) => h.button === 'no');
  assert.deepEqual([no.x + (no.w >> 1), no.y + (no.h >> 1)], [821, 524], 'No = authored (50,100,262,81) + cluster origin');
  const tap = host.tap(pop, 478, 524);
  assert.equal(tap.intent.type, 'rop6-popup');
  assert.deepEqual([tap.intent.pressed, tap.intent.confirm], [0, true], 'Yes -> id 0, confirm (@0x18eb70-@0x18ebce)');
  const closed = host.close(pop);
  assert.equal(closed.intent.type, 'rop6-popup-close', 'the [0x220]/[0x224] pair @0x18e7ce-@0x18e7ec -> H-CA2 resume');
  const agree = host.show({ kind: 'agree', short: 3 });
  assert.deepEqual(agree.origin, { x: 0, y: 0 }, 'mode 3 stays screen-absolute');
  assert.deepEqual(host.back(agree), { propagate: true, intent: null }, 'mode-3 back propagates (@0x18e794 return 0)');
  for (let i = 0; i < 10; i += 1) host.step(agree);
  assert.equal(host.back(agree).propagate, true);
  const back1 = host.show({ kind: 'only', text: 'x', short: 1 });
  assert.deepEqual(host.back(back1), { propagate: false, intent: null }, 'not shown -> swallow-null (@0x18e75c-@0x18e760 return 1)');
});

test('H-CB4: the summary gate + standalone mount and the backlog overlay with voice routing', () => {
  const fresh = new Uint8Array(63);
  assert.equal(roP6SummaryMainMenuGate(fresh), false, 'fresh pool hides the MainMenu SummaryBtn (@0x1912d4 cbz)');
  fresh[10] = 0x04;
  assert.equal(roP6SummaryMainMenuGate(fresh), true, 'any set bit shows it (IsExistVaildItem @0x1565e9)');
  const st = mountRoP6SummaryStandalone({ tables: TABLES, pool: fresh, maxEpi: 0 });
  assert.equal(st.mode, 'standalone', 'MainMenu Create(0) @0x191096');
  assert.equal(st.tap(60, 50).to, 'mainmenu', 'standalone close -> SetDead(1); re-creation unproven');
  const lines = [
    { speaker: 0, voice: 5, text: 'line one' },
    { speaker: -1, voice: -1, text: 'mono line' },
  ];
  const bl = mountRoP6BacklogOverlay({ tables: TABLES, lines });
  assert.equal(bl.formId, 29);
  assert.equal(bl.totalLines(), 3, 'wrapped count + 1 for the named speaker (@0x15d798-ae)');
  assert.equal(typeof bl.nameOf(0).name, 'string', 'SET_13 speaker name resolves');
  assert.equal(bl.nameOf(1).name, null, 'speaker -1 = narration, no name (@0x15db8e leg)');
  const voiced = bl.paintRows().find((r) => r.voiceRect);
  assert.ok(voiced, 'voice button iff voice>=0 (@0x15d5e0-84)');
  const cx = voiced.voiceRect.x + (voiced.voiceRect.w >> 1);
  const cy = voiced.voiceRect.y + (voiced.voiceRect.h >> 1);
  const rep = bl.tap(cx, cy);
  assert.equal(rep.kind, 'replay-voice');
  assert.equal(rep.voice, 5, 'ChStopSound(2,0) + ChPlaySound(2,voice,0,1) (@0x15da34-56)');
  assert.match(bl.voiceVerbs.play, /0x13dc94/);
});

test('H-CF2: script ops route to narr/banner/itempop surfaces; off-band ops return null', () => {
  assert.deepEqual(roP6ScriptSurfaceForOp(69), ROP6_SCRIPT_SURFACE_OPS[69]);
  assert.equal(roP6ScriptSurfaceForOp(69).formId, 16);
  assert.equal(roP6ScriptSurfaceForOp(69).win, 0, 'op69 SetMono r1=0 @0x14a4aa');
  assert.equal(roP6ScriptSurfaceForOp(70).win, 1, 'op70 SetMono r1=1 @0x14a474');
  assert.equal(roP6ScriptSurfaceForOp(71).win, 0, 'op71 win unreached -> loop default 0');
  assert.equal(roP6ScriptSurfaceForOp(107).back, 1, 'op107 -> _sgPopBack1');
  assert.equal(roP6ScriptSurfaceForOp(108).back, 0, 'op108 -> _sgPopBack0');
  assert.equal(roP6ScriptSurfaceForOp(108).formId, 15, 'ShowForm<ItemPop> @0x148b14');
  assert.equal(roP6ScriptSurfaceForOp(220).flag, 0, 'SetGoalState @0x152dba state 1 -> flag 0');
  assert.equal(roP6ScriptSurfaceForOp(223).flag, 1, 'state 2 -> flag 1');
  assert.equal(roP6ScriptSurfaceForOp(221).formId, 6, 'op221 @0x14a6ca goal banner');
  assert.equal(roP6ScriptSurfaceForOp(0), null, 'off-band: null, never throws');
  assert.equal(roP6ScriptSurfaceForOp(999), null);
});

test('H-CF2: narr/banner/itempop mounts drive taps into loop verbs', () => {
  const fired = [];
  const loop = { resolveMono: () => fired.push('mono'), closePopup: () => fired.push('close') };
  // Narr (form 16, win 0 typing): release walks the fade, then mono-tap{done}
  // releases through loop.resolveMono (H-CF1; per-slot unpark table).
  const narr = mountRoP6NarrSurface({ formBytes: blobs[15], infoBytes: UIINFO, text: '가나다', win: 0, loop });
  assert.equal(narr.formId, 16);
  let out = narr.tap(640, 400);
  assert.deepEqual([out.k, out.reveal], ['mono-tap', true], 'first tap reveals (KeypressMonoFade @0x161234)');
  narr.mono.revealDone(); // the host frame input between taps
  out = narr.tap(640, 400);
  assert.equal(out.done, false);
  out = narr.tap(640, 400);
  assert.equal(out.done, false);
  out = narr.tap(640, 400);
  assert.equal(out.done, true, 'third post-reveal tap walks both slots to -1');
  assert.deepEqual(fired, ['mono'], 'done -> resolveMono');
  // Banner named path is tick only.
  const ban = mountRoP6BannerSurface({ formBytes: blobs[5], infoBytes: UIINFO, goalIdx: 111, flag: 0 });
  assert.equal(ban.formId, 6);
  const want = {
    1: [0, 10, 0, 0, { advanced: false }],
    15: [1, 100, 0, 0, { advanced: true }],
    55: [1, 100, 40, 0, { advanced: false }],
    56: [2, 100, 41, 1, { advanced: true }],
    57: [2, 90, 41, 2, { advanced: false }],
    64: [2, 20, 41, 9, { advanced: false }],
    65: [3, 10, 41, 10, { advanced: true, done: true, dead: true }],
  };
  const advancedAges = [];
  for (let age = 1; age <= 65; age += 1) {
    const out = ban.tick();
    if (out.advanced) advancedAges.push(age);
    if (want[age]) {
      assert.deepEqual(
        [ban.banner.state, ban.banner.alpha, ban.banner.ticks, ban.banner.exitTick, out],
        want[age],
      );
    }
  }
  assert.deepEqual(advancedAges, [15, 56, 65]);
  assert.deepEqual(ban.tick(), { advanced: false });
  assert.equal(ban.banner.age, 65);

  // Explicit mount marks stay separate from the tick-only path.
  const early = mountRoP6BannerSurface({ formBytes: blobs[5], infoBytes: UIINFO, goalIdx: 111, flag: 0 });
  early.tick();
  assert.equal(early.spriteEnd(1).advanced, false);
  assert.equal(early.spriteEnd(0).advanced, true);
  assert.deepEqual([early.banner.state, early.banner.age], [1, 1]);
  assert.equal(early.tap(640, 400).k, 'banner-swallowed');

  // The script surface delivers closePopup on the terminal tick only.
  const pop = mountRoP6ItemPopSurface({ formBytes: blobs[14], infoBytes: UIINFO, itemIdx: 1, back: 1, loop });
  assert.equal(pop.back, 1, 'op107 variant');
  assert.deepEqual(pop.tap(640, 400), { k: 'itempop-wait' });
  assert.deepEqual([pop.pop.state, pop.pop.blockedPress], [0, false]);
  for (let age = 1; age <= 19; age += 1) {
    const state = age < 19 ? 0 : 1;
    const alpha = Math.min(100, age * 10);
    assert.deepEqual(pop.tick(), { state, alpha });
  }
  assert.deepEqual(pop.tap(640, 400, 'press'), { k: 'itempop-press' });
  assert.equal(pop.pop.blockedPress, false);
  assert.deepEqual(pop.tap(640, 400), { k: 'itempop-close' });
  assert.deepEqual([pop.pop.state, pop.pop.age, pop.pop.exitTick], [2, 19, 0]);
  for (let age = 20; age <= 44; age += 1) {
    const exitTick = age - 19;
    const state = exitTick >= 25 ? 3 : 2;
    const alpha = Math.max(0, 100 - 10 * exitTick);
    assert.deepEqual(pop.tick(), { state, alpha });
    assert.deepEqual(fired, age < 44 ? ['mono'] : ['mono', 'close']);
  }
  assert.deepEqual(pop.tick(), { state: 3, alpha: 0 });
  assert.deepEqual(pop.tap(640, 400), { k: 'itempop-closing' });
  assert.deepEqual(fired, ['mono', 'close']);

  // The standalone inventory pop steps remaining items without the script call.
  const invPop = mountRoP6ItemPopSurface({ formBytes: blobs[14], infoBytes: UIINFO, itemIdx: 77, back: 0, loop });
  invPop.pop.fromInven = true;
  invPop.pop.remainingItems = [76];
  for (let i = 0; i < 6; i += 1) invPop.tick();
  assert.deepEqual(invPop.tap(640, 400), { k: 'itempop-wait' });
  assert.deepEqual([invPop.pop.itemIdx, invPop.pop.remainingItems], [77, [76]]);
  for (let i = 0; i < 13; i += 1) invPop.tick();
  assert.deepEqual(invPop.tap(640, 400), { k: 'itempop-next', itemIdx: 76 });
  assert.deepEqual(
    [invPop.pop.state, invPop.pop.age, invPop.pop.alpha, invPop.pop.remainingItems],
    [1, 19, 100, []],
  );
  assert.deepEqual(fired, ['mono', 'close']);
  assert.deepEqual(invPop.tap(640, 400), { k: 'itempop-inven' });
  assert.deepEqual([invPop.pop.state, invPop.pop.exitTick], [2, 0]);
  for (let age = 20; age <= 44; age += 1) {
    const exitTick = age - 19;
    const state = exitTick >= 25 ? 3 : 2;
    const alpha = Math.max(0, 100 - 10 * exitTick);
    assert.deepEqual(invPop.tick(), { state, alpha });
  }
  assert.deepEqual([invPop.pop.state, invPop.pop.age, invPop.pop.exitTick], [3, 44, 25]);
  assert.deepEqual(invPop.tick(), { state: 3, alpha: 0 });
  assert.deepEqual(fired, ['mono', 'close']);
});

test('H-CF2: talk cells, credits skip and the common wrapper fire loop verbs', () => {
  const fired = [];
  const loop = {
    setSkip: (v) => fired.push(`skip:${v}`),
    changeAutoMode: (v) => fired.push(`auto:${v}`),
    openBacklog: () => fired.push('backlog'),
    setStaff: (v) => fired.push(`staff:${v}`),
  };
  const talk = mountRoP6TalkCells({ formBytes: blobs[1], infoBytes: UIINFO, loop });
  assert.equal(talk.tap(1230, 740).k, 'talk-skip', 'form-2 skip cell');
  assert.equal(talk.tap(400, 740).k, 'talk-backlog', 'form-2 backlog cell (guarded auto-off + Create @0x15df30 @0x15f624)');
  assert.equal(talk.tap(640, 700).k, 'talk-tap', 'dialogue tap completes/advances (UIKeyPress @0x160d5c)');
  talk.autoToggle();
  assert.deepEqual(fired, ['skip:1', 'backlog', 'auto:1'], 'skip -> SetSkip(1) @0x15f380; auto -> changeAutoMode(1) (ALWAYS toggles, eor @0x15f5a0)');
  const only = mountRoP6OnlySkipSurface({ formBytes: blobs[39], infoBytes: UIINFO, loop });
  assert.equal(only.tap(640, 400, 'press').value, 10, 'form-40 press -> staff 10 (PressStaff @0x16352c)');
  assert.equal(only.tap(640, 400, 'release').value, 5, 'release -> staff 5');
  assert.deepEqual(fired.slice(3), ['staff:10', 'staff:5']);
  const common = mountRoP6CommonSurface({ formBytes: blobs[6], infoBytes: UIINFO, loop });
  assert.equal(common.tap(1230, 740).k, 'talk-skip', 'form-7 skip twin -> SetSkip(1) @0x15f3e1');
  assert.deepEqual(fired.slice(5), ['skip:1']);
});

test('H-CF2: the ScreenRate gate shows on first run (bridge result_switch:1) and never again once chosen', () => {
  // Pre-login (flag still 0) skips exactly like the device's flag-0 leg.
  const off = roP6ScreenRateRoute({});
  assert.deepEqual([off.shown, off.to], [false, 'mainmenu'], 'chosen 0 + server flag 0 -> main menu (beq @0x17e12e -> @0x17e1ce)');
  assert.match(off.cite, /AV27/, 'the cite names the bridge flag source');
  // First run WITH the bridge login (result_switch:1 -> +0x2e5 = 1) SHOWS.
  const on = roP6ScreenRateRoute({ chosen: 0, serverFlag: 1, formBytes: blobs[30], infoBytes: UIINFO });
  assert.equal(on.shown, true, 'gate passes -> ScreenRateMenu::Create @0x1783a0 @0x17e144');
  assert.equal(on.formId, 31);
  const sel = on.tap(800, 500);
  assert.equal(sel.k, 'screenrate-select', 'type-1 cell selects (63x172 @795,355)');
  assert.equal(sel.selected, 1);
  assert.equal(sel.mode, 1, 'type 1 -> display-manager mode 1 (SetFullView @0x152fd8)');
  const dec = on.tap(650, 710);
  assert.equal(dec.k, 'screenrate-decision', 'decision burns the choice');
  assert.deepEqual(dec.stores, { fullview: 1, chosen: 1 }, '[GS+0x329dc]=type + [GS+0x329dd]=1 (@0x17e0a9)');
  assert.deepEqual(dec.save, { slot: 3, a: -1, b: -1 }, 'Save(3,-1,-1) @0x19c838');
  assert.equal(dec.go, 'mainmenu', 'GoMainMenu after the sprite-end state-2 leg (@0x178085)');
  // Never again: the STORED chosen skips even with the flag still armed.
  const again = roP6ScreenRateRoute({ chosen: dec.stores.chosen, serverFlag: 1 });
  assert.deepEqual([again.shown, again.to], [false, 'mainmenu'], '[GS+0x329dd]!=0 -> main menu (bne @0x17e11e -> @0x17e1ce)');
});

test('H-CF2: the event popup mounts empty offline; close works, slots no-op', () => {
  const ev = mountRoP6EventPopupRoute({ formBytes: blobs[40], infoBytes: UIINFO, count: 0 });
  assert.equal(ev.formId, 41, 'MainMenu EventBtn [MainMenu+0x2e8]==0 -> EventPopup::Create @0x1867e0 @0x190220');
  assert.equal(ev.tap(130, 70).k, 'event-close', 'close cell (101..215 x 42..133)');
  assert.deepEqual(ev.tap(640, 250), { k: 'event-slot', slot: 0, noop: true }, 'count 0: one sound then return (@0x18653d-@0x186552) — slot taps no-op (@0x186198)');
});

test('H-CC4: the episode-menu completion % accumulates char + collection info counts', () => {
  const fresh = [0, 1, 2, 3, 4, 5].map((epi) => roP6EpisodeCompletion(TABLES, {}, epi));
  assert.deepEqual(fresh.map((c) => c.total), [98, 61, 107, 115, 168, 211], 'SET_14 + SET_20 + SET_21 + SET_22 per-episode rows (s16 +2/+16/+2/+10)');
  assert.ok(fresh.every((c) => c.got === 0 && c.pct === 0), 'honest-zero switches -> 0%');
  assert.equal(fresh.reduce((a, c) => a + c.total, 0), 760, '597 + 103 + 30 + 30 shipped rows');
  // Seed: all 14 SET_20 epi-1 rows unlocked -> got 14/61 -> trunc(1400/61) = 22.
  const epi1 = roP6EpisodeCompletion(TABLES, { extraOf: (kind) => (kind === 0 ? 1 : 0) }, 1);
  assert.equal(epi1.total, 61);
  assert.equal(epi1.got, 14, 'kind-0 epi-1 rows only (kind-1/2 + char stay 0)');
  assert.equal(epi1.pct, 22, '100*got/total @0x18aa5c-@0x18aa62 (accumulates, flag 0 = no zeroing)');
  // No min-1% rule (unlike the collection screen @0x16929a): got 1/211 -> 0.
  const s22 = TABLES.sheets.SET_22;
  const dv22 = new DataView(s22.rows.buffer, s22.rows.byteOffset, s22.rows.byteLength);
  let epi5id = -1;
  for (let i = 0; i < s22.count; i += 1) {
    if (dv22.getInt16(i * s22.stride + 10, true) === 5) { epi5id = i; break; }
  }
  assert.ok(epi5id >= 0, 'a SET_22 epi-5 row exists (census: 3)');
  const tiny = roP6EpisodeCompletion(TABLES, { extraOf: (kind, id) => (kind === 2 && id === epi5id ? 1 : 0) }, 5);
  assert.deepEqual([tiny.got, tiny.total, tiny.pct], [1, 211, 0], 'trunc(100/211) = 0: raw trunc, no min-1% rule');
  // Rows carry it; the ui4 "100*cleared/total" wording is corrected in §11.
  const m = episodeModelWithGoals(undefined, undefined, { completionTables: TABLES });
  assert.deepEqual(m.rows[1].completion, { epi: 1, got: 0, total: 61, pct: 0 });
  assert.match(m.lane.completionPct, /0x167194/);
});

// ---------------------------------------------------------------------------
// P6-AX §13: the episode menu respects EpiState the way the device does.
// AV28-F4: __Init DELETES the row struct for EpiState-0 mains (tbh @0x18bd04
// case 0 -> free @0x18bf80, no append), so the §9 clear-only rule was half
// the device's gate. The listing rule, device-exact:
//   listed(epi) = STRUCT(epi) present AND clear(goal) != 0,
// where the struct exists iff EpiState(main) != 0 and carries the s16@+0
// (1:2 paid / 2,3:continue-file / bhi:0) that gates the [menu+0x250] cache.
// ---------------------------------------------------------------------------

test('P6-AX §13a: pre-login fresh state frees every struct; THEATER T19 login opens all 6 main tabs with 0 listed missions', () => {
  // Pre-login fresh GameSwitch: every EpiState is 0, so __Init frees every
  // struct (tbh case 0 @0x18bf80) and lists no tabs or rows.
  const gs = createRoP6GameSwitch({ charCount: 27 });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((e) => gs.getEpiState(e)), [0, 0, 0, 0, 0, 0],
    'pre-login fresh GameSwitch starts with every main EpiState at 0');
  const pre = episodeModelWithGoals((e) => gs.getEpiState(e), undefined, { clearStateOf: (g) => gs.getClearGoalState(g) });
  assert.equal(pre.structCount, 0, '[0x3b8] is 0 pre-login: every struct freed (tbh case 0 @0x18bf80)');
  assert.deepEqual(pre.tabs, [], 'pre-login fresh device shows NO episode tabs');
  assert.ok(pre.rows.every((r) => r.listedMissions.length === 0), 'no struct -> no rows, on all 24 rows');
  assert.equal(pre.rows[0].missions.length, 15, 'the sheet ladder is intact underneath');
  assert.equal(pre.rows[0].unlistedGoals.length, 15, 'hidden by the STRUCT gate (clear states unread)');
  assert.equal(pre.rows[0].hasStruct, false);
  assert.equal(pre.rows[0].s16, null);
  assert.ok(pre.rows.slice(6).every((r) => r.attached === false), 'no side attaches with zero structs (@0x18bc96 bhs)');
  // No tab, no start: the row-level intent refuses by name, never throws.
  const s = roP6EpisodeStartFromRow(pre, 0);
  assert.equal(s.refusal, 'rop6-ui-episode-row-no-struct');
  assert.match(s.cite, /0x18bf80/);
  assert.equal(roP6EpisodeStartFromRow(pre, 99).refusal, 'rop6-ui-episode-row-unknown:99');
  // The real login chain (T1->T7->T2->T4->T19->T31->T37) against the offline
  // server: [parity6b] THEATER T19 (@0x1ec538) writes SetEpiState(arrayIndex,
  // episode_switch, 1) per row; the bridge sends switch 2 for all 64 rows
  // (rEpisodeStatus @0x224570: `cleared?3:2`), opening all 6 main tabs while
  // clearGoals stays 0 (so 0 main missions list yet).
  const raw = createRoP6OfflineServer().request('https://vip-myst2-gs.433live.kr:12011/episode/status', '');
  const items = JSON.parse(raw.body).episode_status.episode_items;
  assert.equal(items.length, 64);
  assert.ok(items.every((it) => it.episode_switch === 2), 'fresh /episode/status: all 64 items switch 2');
  const net = createRoP6Net({ gs, tables: TABLES });
  const chain = net.runLoginChain();
  assert.equal(chain.ok, true, 'the fresh login chain completes against the offline server');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((e) => gs.getEpiState(e)), [2, 2, 2, 2, 2, 2],
    '[parity6b] THEATER T19 (@0x1ec538) writes SetEpiState(idx, 2, 1) from bridge episode_switch=2');
  const post = episodeModelWithGoals((e) => gs.getEpiState(e), undefined, { clearStateOf: (g) => gs.getClearGoalState(g) });
  assert.equal(post.structCount, 6, 'post-login THEATER T19 builds structs for all 6 main episodes');
  assert.deepEqual(post.tabs.map((t) => t.epi), [0, 1, 2, 3, 4, 5], 'all 6 main episode tabs exist post-login');
  assert.ok(post.rows.every((r) => r.listedMissions.length === 0), 'clearGoals is still 0 -> 0 main missions listed');
  assert.ok(post.rows.slice(6).every((r) => r.attached === true), 'sides attach once main structs exist');
});

// The loop driver for §13b: text/choice/itempop/printpopup only (the same
// waits the landed play tests drive). Zero verdicts, zero store writes.
async function driveAx13(loop, max = 20000) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
  }
  return r;
}

async function bootAx13() {
  const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const SURFACE = { width: 1280, height: 768 };
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return { boot: b, loop: createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE }) };
}

test('P6-AX §13b: a real chapter clear reveals earned rows — hidden before, listed after, by the STRUCT alone', async () => {
  const { loop } = await bootAx13();
  loop.loadDefOffset(0, false);
  loop.startBlock(2009);
  assert.equal((await driveAx13(loop)).status, 'done');
  // The walk earned TWO arms through its own op220s (zero test writes):
  // goal 0 (the ep0 ladder, op220(0)@2101) and goal 7 — which the sheet
  // proves is a SMALL goal (SET_16 row 7: type 1, epi 0), so page 0 never
  // lists it (the @0x18bdaa main-vector leg skips type 1). EpiStates stay 0.
  assert.equal(loop.getClearGoalState(0), 1);
  assert.equal(loop.getClearGoalState(7), 1);
  const dv16 = new DataView(TABLES.sheets.SET_16.rows.buffer, TABLES.sheets.SET_16.rows.byteOffset, TABLES.sheets.SET_16.rows.byteLength);
  assert.deepEqual([dv16.getInt16(7 * 20 + 4, true), dv16.getInt32(7 * 20 + 12, true)], [1, 0], 'goal 7 = type-1 small goal of ep0 (small-goal lane, never page 0)');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((e) => loop.epiState(e)), [0, 0, 0, 0, 0, 0]);
  const before = episodeModelWithGoals((e) => loop.epiState(e), undefined, { clearStateOf: (g) => loop.getClearGoalState(g) });
  assert.deepEqual(before.tabs.map((t) => t.epi), [], 'earned arms, zero tabs: the device shows nothing before the first clear');
  assert.equal(before.rows[0].listedMissions.length, 0, 'clear(0)=1 is EARNED yet hidden — the §9 rule alone would list it');
  assert.equal(before.rows[0].unlistedGoals.length, 15, 'all 15 bound goals hidden behind the missing struct');
  assert.equal(before.rows[1].listedMissions.length, 0, 'ep1\u2019s type-0 band holds no arms (and its struct is missing too)');
  // The real chapter clear: arm episode 0, fire the act-close block 30006,
  // drive to done. Local SetEpiState(0,3) @0x1485bc + the T34 door
  // SetEpiState(1,2) @0x19a940 (the loop pumps the exchange itself).
  loop.startEpisode({ epiNum: 0 });
  loop.startBlock(30006);
  assert.equal((await driveAx13(loop)).status, 'done');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((e) => loop.epiState(e)), [3, 2, 0, 0, 0, 0], 'cleared 3 + opened 2: the loop\u2019s real post-clear EpiStates');
  assert.equal(loop.getClearGoalState(0), 1, 'the close block arms NOTHING new');
  assert.equal(loop.getClearGoalState(7), 1, 'the reveal below is the STRUCT, not a new arm');
  const m = episodeModelWithGoals((e) => loop.epiState(e), undefined, { clearStateOf: (g) => loop.getClearGoalState(g) });
  assert.deepEqual(m.tabs.map((t) => t.epi), [0, 1], 'after the first clear a device lists exactly episodes 0-1');
  assert.equal(m.structCount, 2);
  assert.deepEqual([m.rows[0].structIdx, m.rows[0].s16], [0, 0], 'cleared ep0: struct 0, s16 0 (no continue file -> @0x18bd20 wrote 0)');
  assert.deepEqual([m.rows[1].structIdx, m.rows[1].s16], [1, 0], 'opened ep1: struct 1, s16 0');
  assert.deepEqual(m.rows[0].listedMissions.map((x) => x.goalIdx), [0], 'the earned arm is REVEALED by the struct');
  assert.deepEqual(m.rows[0].listedMissions.map((x) => x.itemState), [1], 'no continue file -> cache -1 (@0x18a2a6), byte 1');
  assert.equal(m.rows[0].unlistedGoals.length, 14, '14 stay hidden behind the clear gate');
  assert.deepEqual(m.rows[1].listedMissions.map((x) => x.goalIdx), [], 'ep1 struct (position 1) lists nothing: its type-0 band holds no arms (goal 7 is type-1)');
  assert.ok(m.rows.slice(2, 6).every((r) => r.listedMissions.length === 0), 'episodes 2-5 stay hidden (EpiState 0)');
  assert.deepEqual([m.rows[6].attached, m.rows[9].attached, m.rows[12].attached], [true, true, false],
    'sides ride their part-main\u2019s struct: groups 0-1 attach, group 2+ skip (@0x18bc96)');
  // And a REAL tap on the revealed row's Start twin fires the engine pair.
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), m, { formBytes: blobs[27], infoBytes: UIINFO, selected: 0 });
  assert.deepEqual(mount.tapEpisode(0, 0).episode.tabs, [0, 1], 'the mounted menu publishes the device tabs');
  const rows = mount.missionRows();
  assert.equal(rows.length, 1);
  const cx = rows[0].startTwin.x + rows[0].startTwin.w / 2;
  const cy = rows[0].startTwin.y + rows[0].startTwin.h / 2;
  const calls = [];
  const tap = mount.tapMissionRow(cx, cy, { session: { startEpisode: (a) => { calls.push(a); return { intent: a }; } } });
  assert.equal(tap.started, true);
  assert.deepEqual(calls, [{ epiNum: 0, goalIdx: 0 }], 'the revealed row starts the earned goal');
  assert.deepEqual(tap.start, { epiNum: 0, goalIdx: 0, ordinal: 1, via: 'start', cite: tap.start.cite });
});

test('P6-AX §13c: goals bind the g-th STRUCT by position (structIdx), not the episode row', () => {
  withStrictOriginalPolicy(() => {
    // Non-prefix EpiStates [0,2]: ep1's struct sits at position 0, so the
    // device files ep0's goals (+0xc = 0) under it (`ldr [vec+g*4]` @0x18bda6,
    // gate g < struct-count @0x18bd9e; ROP6-B24 strict-original). Unreachable offline — the unlock order
    // (local 3 + T34 2) keeps a prefix — but the RULE is byte-exact.
    const m = episodeModelWithGoals((e) => (e === 1 ? 2 : 0), undefined, { clearStateOf: () => 1 });
    assert.deepEqual(m.tabs.map((t) => t.epi), [1]);
    assert.equal(m.rows[1].structIdx, 0);
    assert.equal(m.rows[1].listedMissions.length, 15, 'position 0 files the 15 goals with +0xc = 0');
    assert.equal(m.rows[1].listedMissions[0].goalIdx, 111, 'ordinal 0 of ep0\u2019s band (111), listed under ep1\u2019s struct');
    assert.equal(m.rows[0].listedMissions.length, 0, 'structless ep0 hides its own band');
    assert.equal(m.rows[0].unlistedGoals.length, 15);
  });
});

test('P6-AX §13d: a paid episode (EpiState 1) lists its rows but NEVER marks — s16 2 caches -1', () => {
  // State 1 appends with s16@+0 = 2 (@0x18bf60-@0x18bf62), so the [menu+0x250]
  // cache gate (`cmp r2,#1` @0x18a29a) fails even WITH a continue file: the
  // page-0 loop still lists clear!=0 rows (it reads no episode state), but
  // every item byte is 1.
  const m = episodeModelWithGoals((e) => (e === 0 ? 1 : 0), () => true, { clearStateOf: () => 1, bigGoalIdxOf: () => 0 });
  assert.equal(m.rows[0].s16, 2);
  assert.equal(m.rows[0].listedMissions.length, 15, 'paid rows list (page 0 reads clear only)');
  assert.ok(m.rows[0].listedMissions.every((x) => x.itemState === 1), 's16 2 -> cache -1 (@0x18a2a6): no byte 2 despite continue + big goal');
  assert.equal(m.tabs.length, 1);
});

test('P6-AX §13e (round 10: pages 1/2 LIST for real): sides attach below the struct count; state-0 sides list empty, the arm stays named', () => {
  const fresh = episodeModelWithGoals();
  assert.ok(fresh.rows.slice(6).every((r) => r.type === 1 && r.attached === false));
  // Post-first-clear states [3,2]: struct-count 2, so groups 0-1 attach.
  const m = episodeModelWithGoals((e) => (e === 0 ? 3 : (e === 1 ? 2 : 0)));
  assert.deepEqual(
    m.rows.slice(6).map((r) => r.attached),
    [true, true, true, true, true, true, false, false, false, false, false, false, false, false, false, false, false, false],
    'groups ride struct[group] iff group < 2 (@0x18bc84-@0x18bc96); the shipped groups are 0,0,0,1,1,1,2,2,2,...',
  );
  // P6-AX round 10: the missionPages refusal is RETIRED — pages 1/2 LIST
  // for real (row.sideMissions). Attached-but-state-0 sides list empty
  // (the EpiState != 0 gate @0x18a37c-@0x18a384); the open residue is the
  // ARM (no offline state-1 writer), named by sideArming.
  assert.equal(m.refusals.missionPages, undefined, 'rop6-ui-episode-mission-pages-1-2 retired: sides list');
  assert.deepEqual(m.rows[0].sideMissions, [], 'attached sides at EpiState 0 list nothing (the != 0 gate)');
  assert.deepEqual(m.rows[0].sideMissions2, [], 'page 2 is the empty +0x34 vector (type-2 rows only @0x18bd1c-@0x18bd20)');
  assert.equal(m.refusals.sideArming.refusal, 'rop6-ui-episode-side-arm-unwritten');
  assert.match(m.refusals.sideArming.cite, /0x152eb4/, 'the cite names the callerless SetClearMainEpi');
});

test('P6-AX §13f: structless taps name the struct gate but keep the refusal NAMES hosts match', () => {
  // An earned-looking clear pool behind ZERO structs (the pre-clear state).
  const m = episodeModelWithGoals(undefined, undefined, { clearStateOf: (g) => (g === 0 || g === 7 ? 1 : 0) });
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), m, { formBytes: blobs[27], infoBytes: UIINFO, selected: 0 });
  assert.deepEqual(mount.missionRows(), [], 'a structless selection mounts empty pages (the OOB tail @0x18aa8c builds none)');
  const tap = mount.tapMissionRow(150, 260, {});
  assert.equal(tap.started, false);
  assert.equal(tap.refusal, 'rop6-ui-episode-row-unlisted', 'NAME kept: hosts (incl. the desktop case) match it');
  assert.match(tap.why, /no struct/, 'the why names the actual gate (tbh case 0), not the clear gate');
  assert.match(tap.cite, /0x18bf80/);
  assert.deepEqual(tap.unlistedGoals.length, 15);
});

test('P6-AX §14: ep1-alone — the device files ep0\'s rows under epi1\'s tab, and the intent + marker ride the STRUCT position', () => {
  withStrictOriginalPolicy(() => {
    // THE LOOP'S EXACT STATE through the NATIVE writer (SetEpiState @0x152e70):
    // episode 1 opened alone (state 2 = the T34 door @0x19a940), episode 0
    // closed. THE §14 RULING (re-derived from the guest this session, ROP6-B24 strict-original): goal g
    // files under struct[g] — `ldr [r2+r3*4]` @0x18bda6 with r2 = [0x3a8]
    // (struct-vector begin @0x18bd8c) and r3 = s32@+0xc gated g < the struct
    // count (@0x18bd9c blt / @0x18bd9e cmp sb + @0x18bda0 bge, sb =
    // (end-begin)/4 @0x18bd64-@0x18bd68) — and CCE tab p shows struct[p]
    // (`ldr [r2+r6*4]` @0x18a28e, gated < [0x3b8] @0x18a280-@0x18a286; page 0
    // iterates struct+0x1c @0x18a300/@0x18b060, clear-gated @0x18b0c2-@0x18b0c4).
    // So ep0's rows under epi1's tab ARE the device — and the intent +0x264 =
    // [0x3b4] (@0x188d20/@0x188d32, written @0x18aac0) plus the big-goal key
    // (r1 = r6 @0x18ae50) ride the STRUCT POSITION with them.
    const gs = createRoP6GameSwitch({ charCount: 27 });
    gs.setEpiState(1, 2, 0);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((e) => gs.getEpiState(e)), [0, 2, 0, 0, 0, 0], 'the native writer holds ep1-alone');
    const m = episodeModelWithGoals((e) => gs.getEpiState(e), (e) => e === 1, { clearStateOf: () => 1, bigGoalIdxOf: (k) => (k === 0 ? 111 : -1) });
    assert.equal(m.structCount, 1, '[0x3b8] = 1: only epi1\'s struct exists');
    assert.deepEqual(m.tabs.map((t) => ({ structIdx: t.structIdx, epi: t.epi })), [{ structIdx: 0, epi: 1 }]);
    assert.equal(m.rows[1].structIdx, 0);
    assert.equal(m.rows[1].s16, 1, 'state 2 + the continue file -> s16 1 (@0x18bd20), so the cache loads');
    // The FILING (confirmed device-exact, no change): ep0's 15 type-0 goals
    // land in struct[0] = epi1's tab; ep1's own 28 goals are DROPPED device-
    // wide (g = 1 >= struct-count 1 @0x18bda0 bge).
    assert.equal(m.rows[1].listedMissions.length, 15, 'position 0 files the 15 goals with +0xc = 0');
    assert.equal(m.rows[1].listedMissions[0].goalIdx, 111, 'ordinal-first of ep0\'s band, listed under epi1\'s struct');
    const ep0band = new Set(m.rows[0].goalList);
    assert.ok(m.rows[1].listedMissions.every((x) => ep0band.has(x.goalIdx)), 'every row under the tab is ep0\'s band');
    assert.ok(!m.rows.some((r) => (r.listedMissions ?? []).some((x) => x.goalIdx === 41)), 'ep1\'s own first goal (41) lists NOWHERE: g=1 >= count 1');
    assert.equal(m.rows[0].listedMissions.length, 0, 'structless ep0 lists nothing');
    // The INTENT rides the struct position: +0x264 = 0 (the tab), not 1.
    const intent = roP6EpisodeStartFromRow(m, 1);
    assert.deepEqual({ epiNum: intent.epiNum, goalIdx: intent.goalIdx }, { epiNum: 0, goalIdx: 41 },
      '+0x264 is the CCE-selected struct position; goalIdx stays the row\'s first-pushed bound goal (the no-slot port join)');
    assert.equal(roP6EpisodeStartFromRow(m, 0).refusal, 'rop6-ui-episode-row-no-struct');
    // The byte-2 marker is keyed by STRUCT position too (r1 = r6 @0x18ae50).
    assert.equal(m.rows[1].listedMissions[0].itemState, 2, 'bigGoalIdxOf(0) = 111 marks under the misbound tab');
    const rowKeyed = episodeModelWithGoals((e) => gs.getEpiState(e), (e) => e === 1, { clearStateOf: () => 1, bigGoalIdxOf: (k) => (k === 1 ? 111 : -1) });
    assert.ok(rowKeyed.rows[1].listedMissions.every((x) => x.itemState === 1), 'a row-keyed big goal (key 1) marks NOTHING: the device reads key 0');
    // A REAL tap on slot 0's Start twin fires the device pair {epiNum: 0, goalIdx: 111}.
    const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), m, { formBytes: blobs[27], infoBytes: UIINFO, selected: 1 });
    assert.deepEqual(mount.tapEpisode(0, 0).episode.tabs, [1], 'the published tab rides epi1\'s struct');
    const rows = mount.missionRows();
    assert.equal(rows[0].goalIdx, 111);
    const calls = [];
    const tap = mount.tapMissionRow(rows[0].startTwin.x + 4, rows[0].startTwin.y + 4, { session: { startEpisode: (a) => { calls.push(a); return { intent: a }; } } });
    assert.equal(tap.started, true);
    assert.deepEqual({ epiNum: tap.start.epiNum, goalIdx: tap.start.goalIdx, ordinal: tap.start.ordinal, via: tap.start.via },
      { epiNum: 0, goalIdx: 111, ordinal: 0, via: 'start' }, 'the Start twin publishes the device pair (+0x264/+0x268)');
    assert.deepEqual(calls, [{ epiNum: 0, goalIdx: 111 }], 'the session sees exactly the engine pair');
  });
});

// ---------------------------------------------------------------------------
// P6-AX round 10: the 18 side stories list on pages 1/2 for real, unlock
// through the real net/offline-server handle at price 0, and Start fires
// the side's first block. The mains prefix rows are UNCHANGED (AV3b J1/J2
// gate: fresh 0/0, clear-all 6/94).
// ---------------------------------------------------------------------------

test('P6-AX round 10: side rows list on page 1 with item 3/1, hubs 113..115, +16 labels — mains unchanged', () => {
  // ep0 open (struct 0), group-0 sides at 1/2/0: sides 6,7 list; 8 skips.
  const m = episodeModelWithGoals((e) => (e === 0 ? 3 : (e === 6 ? 1 : (e === 7 ? 2 : 0))), (e) => e === 0, { clearStateOf: () => 1 });
  const sides = m.rows[0].sideMissions;
  assert.deepEqual(sides.map((s) => s.epi), [6, 7], 'attach order = ascending SET_15 (the plain walk @0x18a34e-@0x18a356), EpiState 0 skipped @0x18a37c-@0x18a384');
  assert.deepEqual(sides.map((s) => s.itemState), [3, 1], 'item 3 iff EpiState == 1 (`cmp #1; ite ne` @0x18a3d6-@0x18a3de)');
  assert.deepEqual(sides.map((s) => [s.unlockable, s.startable]), [[true, false], [false, true]], 'byte 3 -> Unlock @0x18a506, byte 1 -> Start @0x18aaf8');
  assert.deepEqual(sides.map((s) => s.hub), [113, 114], 'hub = s16@+0x14 (the FALSE-leg hub @0x17644e)');
  assert.ok(sides.every((s) => s.group === 0));
  // The row text is the +16 string (item+0x3c @0x18a3e8/@0x18a3f4), NOT the
  // +12 short title — and the side rows carry both.
  assert.ok(sides[0].label.length > sides[0].title.length, `label (+16) is the long row text, title (+12) the short one (got ${sides[0].label.length} vs ${sides[0].title.length})`);
  assert.match(sides[0].title, /^101\./, 'side 6 titles "101. ..." from +12');
  assert.deepEqual(m.rows[0].sideMissions2, [], 'page 2 (+0x34) is empty: type-2 rows only @0x18bd1c-@0x18bd20');
  assert.equal(m.rows[6].sideMissions, null, 'sides own no struct, so no side lists');
  // THE MAINS PREFIX IS UNCHANGED: same states minus the sides.
  const bare = episodeModelWithGoals((e) => (e === 0 ? 3 : 0), (e) => e === 0, { clearStateOf: () => 1 });
  assert.deepEqual(m.rows[0].listedMissions, bare.rows[0].listedMissions, 'page-0 rows are untouched by the side listing');
  assert.equal(m.structCount, 1);
  // The AV3b J1/J2 gate: fresh 0/0, clear-all 6/94.
  const fresh = episodeModelWithGoals(undefined, undefined, { clearStateOf: () => 1 });
  assert.equal(fresh.structCount, 0, 'J1 fresh: 0 tabs');
  assert.equal(fresh.rows.reduce((n, r) => n + (r.listedMissions ? r.listedMissions.length : 0), 0), 0, 'J1 fresh: 0 listed');
  const all = episodeModelWithGoals(() => 3, (e) => e === 0, { clearStateOf: () => 1 });
  assert.equal(all.structCount, 6, 'J2 clear-all: 6 tabs');
  assert.equal(all.rows.reduce((n, r) => n + (r.listedMissions ? r.listedMissions.length : 0), 0), 94, 'J2 clear-all: 94 listed');
  // ...and under clear-all every attached side lists with item 1 (state 3).
  assert.ok(all.rows.slice(0, 6).every((r) => r.sideMissions.length === 3 && r.sideMissions.every((s) => s.itemState === 1)),
    'clear-all: 3 sides per tab, all item 1 (Start-bound)');
});

test('P6-AX round 10: a paid side unlocks through the real net handle at price 0 and re-lists with the Start twin', async () => {
  // Fresh login: the bridge's episode/status says switch 2 everywhere with
  // item_price 0 — and the guest holds EpiState 0 on every side.
  const raw = createRoP6OfflineServer().request('https://vip-myst2-gs.433live.kr:12011/episode/status', '');
  const items = JSON.parse(raw.body).episode_status.episode_items;
  const side6 = items.find((it) => it.item_local_idx === 6);
  assert.equal(side6.item_price, 0, 'the bridge prices side 6 at 0 ("item_price":0, the shipped literal)');
  assert.deepEqual(JSON.parse(raw.body).episode_status.extra_episode_items, [], 'extra_episode_items [] — the T19 mirror fills, EpiState untouched');
  // [parity6b] THEATER T19 (@0x1ec538) writes SetEpiState(arrayIndex, 2, 1)
  // for all 64 bridge rows (including sides 6..8). Verify pre-login 0 ->
  // post-login 2, then explicitly arm side 6 as paid (state 1) with sibling
  // sides 7..8 closed (state 0) to exercise the task-22 purchase leg.
  const { loop } = await bootAx13();
  assert.deepEqual([6, 7, 8].map((e) => loop.epiState(e)), [0, 0, 0], 'pre-login sides start at 0');
  loop.net.runLoginChain();
  assert.deepEqual([6, 7, 8].map((e) => loop.epiState(e)), [2, 2, 2], '[parity6b] post-login THEATER T19 sets sides 6..8 to switch 2');
  loop.gameSwitch().setEpiState(0, 3, 0); // the tab
  loop.gameSwitch().setEpiState(6, 1, 0); // the paid side (SetEpiState @0x152e70)
  loop.gameSwitch().setEpiState(7, 0, 0); // isolate side 6 on page 1
  loop.gameSwitch().setEpiState(8, 0, 0);
  const model = roP6EpisodeRowsModel({
    records: TABLES.sheets.SET_15.rows, count: TABLES.sheets.SET_15.count,
    textAt: (o) => getRoP6Text(TABLES, o),
    goalRecords: TABLES.sheets.SET_16.rows, goalCount: TABLES.sheets.SET_16.count,
    clearStateOf: () => 1, bigGoalIdxOf: () => -1, continueOf: () => false,
    epiStateOf: (e) => loop.epiState(e),
  });
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model, { formBytes: blobs[27], infoBytes: UIINFO, selected: 0 });
  assert.equal(mount.sidePage(), 0);
  const pg = mount.setSidePage(1);
  assert.equal(pg.sidePage, 1, '[0x258] = 1');
  assert.equal(pg.scroll.scroll, 0, 'the page switch resets the scroll (SetFirstItem(0) @0x18ad4a)');
  const rows = mount.sideRows();
  assert.deepEqual(rows.map((r) => r.epi), [6], 'only the paid side lists');
  assert.equal(rows[0].itemState, 3);
  assert.ok(rows[0].unlockTwin && rows[0].startTwin === null, 'byte 3 binds Unlock only (@0x18a506)');
  // No net handle: the unlock refuses BY NAME, never throws.
  const nonet = mount.tapSideRow(rows[0].unlockTwin.x + 3, rows[0].unlockTwin.y + 3, {});
  assert.equal(nonet.unlocked, false);
  assert.equal(nonet.refusal, 'rop6-ui-episode-unlock-net-missing');
  assert.equal(loop.epiState(6), 1, 'nothing moved without the handle');
  // THE REAL PURCHASE: task 22 through the loop's net + offline server.
  const tap = mount.tapSideRow(rows[0].unlockTwin.x + 3, rows[0].unlockTwin.y + 3, { session: loop });
  assert.equal(tap.twin, 'unlock');
  assert.equal(tap.unlocked, true, 'result 0 from the offline server');
  assert.equal(tap.purchase.result, 0);
  assert.ok((tap.purchase.applied || []).some((a) => /t22:epi\(6\)=2/.test(a)), `the result-0 leg wrote SetEpiState(6,2,0)+Save @0x199e76 (got ${JSON.stringify(tap.purchase.applied)})`);
  assert.equal(tap.purchase.task, 22, 'task 22 = shop/purchaseItem (r0 = 0x16 @0x188cd8)');
  assert.equal(loop.epiState(6), 2, 'the guest pool holds the unlock');
  // Rebuild (the port's NetCB rebind @0x187984-@0x1879f4): Start twin now.
  const model2 = roP6EpisodeRowsModel({
    records: TABLES.sheets.SET_15.rows, count: TABLES.sheets.SET_15.count,
    textAt: (o) => getRoP6Text(TABLES, o),
    goalRecords: TABLES.sheets.SET_16.rows, goalCount: TABLES.sheets.SET_16.count,
    clearStateOf: () => 1, bigGoalIdxOf: () => -1, continueOf: () => false,
    epiStateOf: (e) => loop.epiState(e),
  });
  const mount2 = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model2, { formBytes: blobs[27], infoBytes: UIINFO, selected: 0 });
  mount2.setSidePage(1);
  const rows2 = mount2.sideRows();
  assert.deepEqual(rows2.map((r) => [r.epi, r.itemState]), [[6, 1]], 'state 2 -> item 1 (@0x18a3d6-@0x18a3de)');
  assert.ok(rows2[0].startTwin && rows2[0].unlockTwin === null, 'byte 1 binds Start only (@0x18aaf8 — never Detail on sides)');
});

test('P6-AX round 10: the side Start twin fires the side ROW with goal -1 and the hub band runs its first block', async () => {
  const { loop } = await bootAx13();
  loop.net.runLoginChain();
  loop.gameSwitch().setEpiState(0, 3, 0);
  loop.gameSwitch().setEpiState(6, 2, 0); // unlocked
  const model = roP6EpisodeRowsModel({
    records: TABLES.sheets.SET_15.rows, count: TABLES.sheets.SET_15.count,
    textAt: (o) => getRoP6Text(TABLES, o),
    goalRecords: TABLES.sheets.SET_16.rows, goalCount: TABLES.sheets.SET_16.count,
    clearStateOf: () => 1, bigGoalIdxOf: () => -1, continueOf: () => false,
    epiStateOf: (e) => loop.epiState(e),
  });
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model, { formBytes: blobs[27], infoBytes: UIINFO, selected: 0 });
  mount.setSidePage(1);
  const rows = mount.sideRows();
  assert.deepEqual(rows.map((r) => r.epi), [6, 7, 8], 'post-login THEATER T19 lists all 3 unlocked group-0 sides (row 0 = side 6)');
  const tap = mount.tapSideRow(rows[0].startTwin.x + 3, rows[0].startTwin.y + 3, { session: loop });
  assert.equal(tap.twin, 'start');
  assert.equal(tap.started, true);
  // +0x264 = the SIDE ROW (@0x188e66) — NOT the struct position (mains
  // report [0x3b4]; sides report the recPtr-derived SET_15 index).
  assert.deepEqual({ epiNum: tap.start.epiNum, goalIdx: tap.start.goalIdx, via: tap.start.via },
    { epiNum: 6, goalIdx: -1, via: 'side-start' }, '+0x264 = side row, +0x268 = -1 @0x188e3a');
  assert.equal(tap.start.hub, 113);
  assert.match(tap.start.cite, /0x188e66/);
  assert.equal(tap.startResult.fired.hubMap, 113, 'the FALSE leg hubs side 6 at map 113 (s16@+0x14 @0x17644e)');
  // The hub band fires the side's first block through mapFirstScript.
  const f113 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_113.bin')));
  assert.equal(loop.loadFieldBytes(f113, 113).loaded, true);
  const fire = loop.mapFirstScript();
  assert.equal(fire.fired, 113000, 'slot -1 fires the hub-113 band (@0x177a42-@0x177a44)');
  // [P6-C04] the side's two locked crosses (113002 -> map 29, 113003 -> map 152) show their
  // resident records and fire the locked offsets 113003 / 113004 on their first tick.
  for (const m of [29, 152]) assert.equal(loop.preloadFieldBytes(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', `1_${m}.bin`))), m).resident, true);
  const r = await driveAx13(loop);
  assert.deepEqual(loop.crossState().path, ['map-first-band:113000', 'map-first:113003', 'map-first:113004']);
  assert.equal(loop.fieldState().fieldNo, 152);
  assert.equal(r.status, 'done', "side 6's first block (113000) runs to done — the hub-arrival beat, earned by the Start tap, never auto-won");
});

test('P6-AX round 10: structless entries fall back to the selected row; the [0x254]/[0x24c] entry legs are pinned', () => {
  const model = episodeModelWithGoals((i) => (i === 0 ? 3 : 0), (i) => i === 0);
  const mount = mountRoP6EpisodeScreen(byId(ROP6_EPISODE_FORM), model, { formBytes: blobs[27], infoBytes: UIINFO, selected: 1 });
  // Structless (ep1 closed): fresh [0x3b4] = -1 (ctor @0x187d20) and
  // list-mode CCE takes `bls @0x18aa94` and WRITES the selected epi — so
  // falling back to the selected row matches the device normal path (AV33
  // defect 1 refuted "no ctor store"; the OOB skip needs [0x254]>=1 AND
  // empty pages @0x18aaba).
  const calls = [];
  const nw = mount.tapEpisodeEntry('new', { session: { startEpisode: (x) => { calls.push(x); return { ok: true }; } } });
  assert.equal(nw.started, true);
  assert.deepEqual({ epiNum: nw.start.epiNum, goalIdx: nw.start.goalIdx }, { epiNum: 1, goalIdx: -1 }, 'structless new falls back to the selected row');
  assert.match(nw.start.cite, /0x18aaba/);
  assert.deepEqual(calls, [{ epiNum: 1, goalIdx: -1 }]);
  // The mode/created-epi table both entries gate on.
  assert.deepEqual(
    [ROP6_EPISODE_MENU_STATE.modeOffset, ROP6_EPISODE_MENU_STATE.createdEpiOffset, ROP6_EPISODE_MENU_STATE.pageOffset, ROP6_EPISODE_MENU_STATE.selectedStructOffset],
    [0x254, 0x24c, 0x258, 0x3b4],
  );
  assert.deepEqual(
    [ROP6_EPISODE_MENU_STATE.modeFresh, ROP6_EPISODE_MENU_STATE.modeOverview, ROP6_EPISODE_MENU_STATE.modeList, ROP6_EPISODE_MENU_STATE.modeSlideIn, ROP6_EPISODE_MENU_STATE.modeCloseStart],
    [-1, 0, 1, 2, 3],
    'ctor -1 @0x187c6a; overview 0 (Down gate @0x189b60); list 1 (Up/Close @0x189ac0/@0x1885a4); slide-in 2; slide-out 3',
  );
});

test('P6-AX §15: the backlog mount — ONE app call site; real session lines in, two audio verbs + talk resume out', () => {
  // (1) THE STRUCTURAL PIN: mountRoP6BacklogOverlay has ZERO live call sites in
  // src/packs/rop6/index.js (the entrypoint only forwards) and exactly ONE live
  // call site in src/packs/rop6/host/overlays.js, inside the [p6-AX] hunk.
  const indexLines = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'index.js'), 'utf8').split('\n');
  const liveIndex = [];
  indexLines.forEach((ln, i) => {
    const t = ln.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('import ')) return;
    if (/mountRoP6BacklogOverlay\s*\(/.test(ln)) liveIndex.push(i + 1);
  });
  assert.deepEqual(liveIndex.length, 0, 'zero live mount call sites remain in the entrypoint');
  const overlaysLines = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'overlays.js'), 'utf8').split('\n');
  const live = [];
  overlaysLines.forEach((ln, i) => {
    const t = ln.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('import ')) return;
    if (/mountRoP6BacklogOverlay\s*\(/.test(ln)) live.push(i + 1);
  });
  assert.deepEqual(live.length, 1, 'exactly ONE live mount call site');
  assert.ok(overlaysLines.slice(Math.max(0, live[0] - 45), live[0]).join('\n').includes('[p6-AX step 15]'), 'the call site lives in the [p6-AX] hunk');

  // (2) OPEN FROM THE TALK CELL with the loop's REAL backlog: drive block
  // 2009 to its SECOND text wait (motion-only; text waits stay parked).
  const motion = ['mono', 'field', 'fieldzoom', 'flashlightcam', 'camera', 'camera2', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'talk', 'goal', 'flashlight', 'delay'];
  const resolveMotionOnly = (sess, st) => {
    if (st.waits.some((w) => motion.includes(w))) {
      sess.resolveTalk(); sess.resolveField(); sess.resolveCamera(); sess.resolveObj(); sess.resolveFade();
      sess.resolveEffect(); sess.resolveCover(); sess.resolveEffWait(); sess.resolveStaff(); sess.resolveCutIn();
      sess.resolveGoal(); sess.resolveMono(); sess.resolveFlashLight(); sess.stepFades();
    }
  };
  // [p6-VD] the guest clock (+33 ms per tick), not Date.now(): block 2009's
  // op121 waits are SECONDS (SetDelayT @0x1b061c x1000), which a tight loop on
  // the wall clock never lets elapse.
  let clockMs = 1000;
  const tickToText = (sess) => {
    let st = sess.tick(clockMs += ROP6_FRAME_PERIOD_MS);
    for (let i = 0; i < 900 && !(st.waits || []).includes('text') && st.status !== 'done'; i += 1) { resolveMotionOnly(sess, st); st = sess.tick(clockMs += ROP6_FRAME_PERIOD_MS); }
    return st;
  };
  const { chunks } = loadChunks();
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(2009);
  assert.ok(tickToText(sess).waits.includes('text'), 'parked at the first text wait');
  sess.advanceText();
  assert.ok(tickToText(sess).waits.includes('text'), 'parked at the second text wait');
  const lines = sess.vmPrintState().backlog.map((l) => ({ ...l }));
  assert.equal(lines.length, 2, 'two REAL logged lines (op64 @0x163dc6 -> AddLog @0x15d160)');
  assert.deepEqual(lines.map((l) => l.text), ['후...', '\x077시야를 뿌옇게 가린 연기 너머로 광장을 보았다.\x0b'], 'the session bytes, control bytes included');
  // The form-2 backlog cell routes into the REAL session verb (the device
  // opener `_sgBacklogBut__OnAction @0x15f65c` -> StartBacklog @0x15f624).
  const talk = mountRoP6TalkCells({ formBytes: blobs[1], infoBytes: UIINFO, loop: sess });
  assert.equal(talk.tap(400, 740).k, 'talk-backlog');
  assert.equal(sess.vmPrintState().backlogOpen, true, 'StartBacklog ran');
  // (auto beside it: the loop toggles unconditionally; the device forces OFF
  // — `ldrb [auto+4]; cbz` @0x15f62e-30 — a loop hunk, NOT asserted here.)
  const scr = mountRoP6BacklogOverlay({ tables: TABLES, lines, leadId: -1, measure: null });
  assert.deepEqual(scr.rows().map((r) => r.text), lines.map((l) => l.text), 'rows carry the session texts verbatim (AddLog field order @0x15d161)');
  assert.deepEqual(scr.rows().map((r) => r.voice), [514, -1], 'voices ride with their lines');
  assert.deepEqual(scr.rows().map((r) => r.color), [ROP6_BACKLOG_COLOR_OTHER, ROP6_BACKLOG_COLOR_OTHER], 'leadId -1 -> the OTHER rule for every row (@0x161432)');
  const bp = planRoP6Backlog(scr);
  assert.ok(bp.rows.length >= 1 && bp.rules.length >= 1, 'the paint plan covers rows + rules');
  const voiced = scr.paintRows().find((r) => r.voiceRect);
  assert.ok(voiced, 'the voiced line shows its voice twin (voice>=0 @0x15d5e0-84)');

  // (3) REPLAY-VOICE runs the two audio verbs on the REAL controller, device
  // order: ChStopSound(2,0) @0x13dad0 (@0x15da40) then ChPlaySound(2,voice,0,1)
  // @0x13dc94 (@0x15da52); the module already no-ops voice<0 (@0x15da30-32).
  const rep = scr.tap(voiced.voiceRect.x + (voiced.voiceRect.w >> 1), voiced.voiceRect.y + (voiced.voiceRect.h >> 1));
  assert.equal(rep.kind, 'replay-voice');
  assert.equal(rep.voice, 514, 'block 2009 line 1 carries voice 514 (op64 s16@+10)');
  const audioFiles = new Set(fs.readdirSync(path.join(A6, 'audio')));
  const ctl = createRoP6AudioController({ tables: TABLES, soundExists: (n) => audioFiles.has(n) });
  // [p6-AUA] pin moved: the controller starts at stored vol 0 (InitBgmFxVoice T @0x18dd42) and a booted engine has run
  // InitFirstVolValue (T @0x18e914) — without it SetBgmVolDown skips a zero BGM vol (@T 0x18e2e6) and no 'duck' is logged;
  // the replay is ChStopSound(2,0) + ChPlaySound(2,id,0,1) with NO volume leg (T @0x1ae8b4 / @0x1ae8c8), as app.js runs it.
  ctl.initFirstVolValue({ bgm: 50, eff: 60, voice: 100 });
  const base = ctl.callsOf().length;
  ctl.stopChannel(2, 0);
  ctl.chPlaySound(2, 0, rep.voice, 1);
  const calls = ctl.callsOf().slice(base);
  assert.deepEqual(calls[0], { op: 'stop', bus: 2, slot: 0 }, 'ChStopSound(2,0) FIRST');
  const playCall = calls.find((c) => c.op === 'play');
  assert.equal(playCall.bus, 2, 'voice bus (the @0x13dd7c lane)');
  assert.equal(playCall.slot, 0, 'replay slot (r3 = 0 @0x15da4c)');
  assert.equal(playCall.name, ctl.resolveSound(514).name, 'voice 514 resolves to its shipped file');
  assert.ok(calls.some((c) => c.op === 'duck'), 'the bus-2 duck rides along (@0x13dd8c)');

  // (4) CLOSE resumes talk: the tap KIND is close; close itself writes
  // NOTHING (Disappear @0x15d7cc -> CheckClose @0x15d84c -> SetDead @0x1be43c),
  // and the parked text wait answers the next advance.
  const parkedText = sess.vmPrintState().text;
  assert.equal(scr.tap(680, 735).kind, 'close', 'the close twin centre (backlog.js ROP6_BACKLOG_CLOSE)');
  sess.advanceText();
  const st = tickToText(sess);
  const after = sess.vmPrintState().text;
  assert.ok(after !== parkedText || st.status === 'done', 'the parked wait answered — talk resumed (VM out of its wait state)');
});

// ------------------------------------------- P6-C26 in-game menu device model
test('P6-C26: Create/__Init opens a mode child (first-available from request 0)', () => {
  const m = createRoP6InGameMenu();
  assert.deepEqual(m.avail, [1, 1, 1, 1, 1], 'createArg 0: every mode available (@T 0x1ca2b0-d0)');
  assert.equal(m.curMode, 0);
  assert.equal(m.child, 0, '__Init tail __ChangeMode(0,1) @T 0x1ca442');
  assert.equal(m.phase, 'open');
  assert.deepEqual(m.initial, { mode: 0, b: 1 });
  const s = m.snapshot();
  assert.deepEqual(s.rows[0].act, { shown: true, state: 0, age: 0 }, 'mode 0 Act Show(1)+CS(0) @T 0x1ca1aa-c4');
  assert.equal(s.rows[0].noAct.shown, false);
  for (let i = 1; i < 5; i += 1) {
    assert.deepEqual(s.rows[i].noAct, { shown: true, state: 0, age: 0 }, `mode ${i} NoAct Show(avail)+CS(0)`);
    assert.equal(s.rows[i].act.shown, false);
  }
  for (const r of s.rows) {
    assert.equal(r.touch, false, 'Touch Show(0) @T 0x1ca32c');
    assert.deepEqual(r.sel, { shown: false, state: 1, age: 0 }, 'Sel CS(1) fallback + Show(0) @T 0x1ca30e');
  }
  assert.equal(s.chrome.save.shown, true, 'Save art Show(createArg^1)=1 @T 0x1ca26e');
  assert.equal(s.chrome.load.shown, true);
  // createArg = 1 hides mode 0 (Save/Load art too) and opens mode 1.
  const m1 = createRoP6InGameMenu({ createArg: 1 });
  assert.deepEqual(m1.avail, [0, 1, 1, 1, 1]);
  assert.equal(m1.curMode, 1);
  assert.equal(m1.child, 1);
  const s1 = m1.snapshot();
  assert.equal(s1.rows[0].act.shown, false);
  assert.equal(s1.rows[0].noAct.shown, false);
  assert.deepEqual(s1.rows[1].act, { shown: true, state: 0, age: 0 });
  assert.equal(s1.chrome.save.shown, false);
  assert.equal(s1.chrome.load.shown, false);
  assert.equal(createRoP6InGameMenu({ createArg: true }).curMode, 1);
  // request is normalised as on the device (clamp >4 -> 0).
  assert.equal(createRoP6InGameMenu({ request: 3 }).curMode, 3);
  assert.equal(createRoP6InGameMenu({ request: 5 }).curMode, 0);
  assert.equal(createRoP6InGameMenu({ request: -1 }).curMode, 0);
  assert.equal(createRoP6InGameMenu({ createArg: 1, request: 4 }).curMode, 4);
  assert.equal(createRoP6InGameMenu({ createArg: 1, request: 0 }).curMode, 1);
  assert.deepEqual(ROP6_INGAMEMENU_CREATE_SITES.map((s) => [s.site, s.createArg, s.reachable]),
    [['hud', 0, true], ['inven', 'type^1', true], ['select', 1, false]]);
  assert.match(ROP6_INGAMEMENU_DEVICE.closeCheck, /0x1c9f8c/);
});

test('P6-C26: one-shot lengths equal the shipped sprite data', () => {
  const lenOf = (off, state) => {
    const slot = roP6SpriteSlots7(blobs[16], off)[state];
    const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${slot.set}.bin`)));
    const parsed = parseRoP6SpriteSet(bytes, slot.set);
    return parsed.spriteDatas[slot.data].cuts.reduce((a, c) => a + (Number.isInteger(c.duration) ? c.duration : 0) + 1, 0);
  };
  assert.deepEqual(ROP6_INGAMEMENU_ANIM_TICKS.bg, { 0: lenOf(104, 0), 2: lenOf(104, 2) });
  // State 5 (the linked press) plays the state-3 slot (ChangeState tbb 3/5 -> slot 3).
  assert.deepEqual(ROP6_INGAMEMENU_ANIM_TICKS.cancelArt, { 0: lenOf(188, 0), 2: lenOf(188, 2), 5: lenOf(188, 3) });
  assert.deepEqual(ROP6_INGAMEMENU_ANIM_TICKS.save, { 0: lenOf(1352, 0), 2: lenOf(1352, 2), 5: lenOf(1352, 3) });
  assert.deepEqual(ROP6_INGAMEMENU_ANIM_TICKS.load, { 0: lenOf(1436, 0), 2: lenOf(1436, 2), 5: lenOf(1436, 3) });
  assert.equal(ROP6_INGAMEMENU_ANIM_TICKS.cancelArt[5], 1, 'Cancel slot 3 = 71/0, one cut');
  assert.equal(ROP6_INGAMEMENU_ANIM_TICKS.save[5], 5, 'Save slot 3 = 81/3, five cuts');
  for (let m = 0; m < 5; m += 1) {
    const b = ROP6_INGAMEMENU_SPRITE_BLOBS[m];
    assert.deepEqual(ROP6_INGAMEMENU_ANIM_TICKS.act[m], { 0: lenOf(b.act, 0), 2: lenOf(b.act, 2), 4: lenOf(b.act, 4) }, `act ${m}`);
    assert.deepEqual(ROP6_INGAMEMENU_ANIM_TICKS.noAct[m], { 0: lenOf(b.noAct, 0), 2: lenOf(b.noAct, 2), 4: lenOf(b.noAct, 4) }, `noAct ${m}`);
  }
  assert.deepEqual(ROP6_INGAMEMENU_ANIM_TICKS.act.map((t) => t[0]), [9, 10, 11, 12, 13]);
  assert.equal(ROP6_INGAMEMENU_ANIM_TICKS.noAct[2][4], 5);
});

test('P6-C26: rows reveal at their appear end (ProcessTick + OnSpriteEnd_ModeBtn)', () => {
  const m = createRoP6InGameMenu();
  const e8 = m.tick(8);
  assert.ok(!e8.some((e) => e.type === 'touch-shown'), 'no row Touch before its appear end');
  assert.equal(m.snapshot().chrome.bg.state, 1, 'bg state 0 ends at pump 4 (len 4)');
  const e9 = m.tick(1);
  assert.ok(e9.some((e) => e.type === 'touch-shown' && e.mode === 0 && e.pump === 9));
  assert.ok(e9.some((e) => e.type === 'act-steady' && e.mode === 0));
  const r0 = m.snapshot().rows[0];
  assert.equal(r0.sel.shown, true);
  assert.equal(r0.act.state, 1);
  assert.equal(r0.cnt, true);
  assert.ok(m.tick(1).some((e) => e.type === 'touch-shown' && e.mode === 1 && e.pump === 10));
  assert.equal(m.snapshot().rows[1].cnt, null, 'mode 1 has no UpdateCnt helper');
  assert.ok(m.tick(1).some((e) => e.type === 'touch-shown' && e.mode === 2 && e.pump === 11));
  assert.equal(m.snapshot().rows[2].cnt, true);
  assert.ok(m.tick(1).some((e) => e.type === 'touch-shown' && e.mode === 3 && e.pump === 12));
  assert.equal(m.snapshot().rows[3].cnt, true);
  assert.equal(m.rowTouchShown(4), false);
  assert.ok(m.tick(1).some((e) => e.type === 'touch-shown' && e.mode === 4 && e.pump === 13));
  assert.equal(m.rowTouchShown(4), true);
  // createArg 1: row 0 never shows Touch; Act1 (len 10) reveals mode 1 at pump 10.
  const m1 = createRoP6InGameMenu({ createArg: 1 });
  const e = m1.tick(10);
  assert.ok(e.some((x) => x.type === 'touch-shown' && x.mode === 1 && x.pump === 10));
  assert.ok(!e.some((x) => x.type === 'touch-shown' && x.pump < 10));
  m1.tick(3);
  assert.equal(m1.rowTouchShown(0), false);
  assert.equal(m1.rowTouchShown(4), true);
});

test('P6-C26: a row tap is __ChangeMode(m,0) with the transition gate and ingame_menu_left_tab', () => {
  const m = createRoP6InGameMenu();
  m.settle();
  assert.deepEqual(m.tapRow(2),
    { consumed: true, changed: true, from: 0, to: 2, childHide: 0, childShow: 2, sound: 'ingame_menu_left_tab' });
  const s = m.snapshot();
  assert.equal(s.rows[0].sel.shown, false);
  assert.deepEqual(s.rows[0].act, { shown: true, state: 4, age: 0 }, 'old Act CS(4) @T 0x1ca1a4');
  assert.deepEqual(s.rows[2].noAct, { shown: true, state: 4, age: 0 }, 'touch: NoAct Show(1)+CS(4) @T 0x1ca15e-6c');
  assert.equal(s.rows[2].act.shown, false);
  assert.equal(m.child, 2);
  const blocked = m.tapRow(3);
  assert.equal(blocked.consumed, true);
  assert.equal(blocked.changed, false);
  assert.equal(blocked.blocked, 'transition', 'Act[cur] not in state 1 @T 0x1ca204-08');
  assert.equal(m.curMode, 2);
  m.tick(4);
  assert.equal(m.tapRow(3).blocked, 'transition', 'state 4 lasts 5 pumps');
  const e5 = m.tick(1);
  assert.ok(e5.some((x) => x.type === 'row-idle' && x.mode === 0));
  assert.ok(e5.some((x) => x.type === 'act-steady' && x.mode === 2));
  const s2 = m.snapshot();
  assert.equal(s2.rows[0].act.shown, false);
  assert.equal(s2.rows[0].noAct.shown, true);
  assert.equal(s2.rows[0].noAct.state, 1);
  assert.equal(s2.rows[2].act.shown, true);
  assert.equal(s2.rows[2].act.state, 1);
  assert.equal(s2.rows[2].sel.shown, true);
  const same = m.tapRow(2);
  assert.equal(same.changed, false, 'tapping the current mode is a __ChangeMode no-op @T 0x1ca11e');
  assert.equal(same.sound, null);
  assert.equal(m.tapRow(3).to, 3);
  const m1 = createRoP6InGameMenu({ createArg: 1 });
  m1.settle();
  assert.equal(m1.tapRow(0).refusal, 'rop6-ui-ingamemenu-row-touch-hidden');
  assert.throws(() => m.tapRow(5), (e) => e.code === 'rop6-ui-bad-ingamemenu-mode');
});

test('P6-C26: Cancel -> m_sgBackGound state 2 -> CloseCheck verdict (10 pumps)', () => {
  const m = createRoP6InGameMenu({ ingameState: 4 });
  m.settle();
  m.tapRow(4);
  m.tick(5);
  const c = m.cancel();
  assert.deepEqual(c, { consumed: true, repeat: false, childDisappear: 4 });
  assert.equal(m.phase, 'closing');
  const s = m.snapshot();
  for (const r of s.rows) { assert.equal(r.touch, false); assert.equal(r.sel.shown, false); }
  assert.equal(s.chrome.bg.state, 2);
  assert.equal(s.chrome.cancelArt.state, 2);
  assert.equal(s.chrome.save.state, 2);
  assert.equal(s.rows[4].act.state, 2);
  for (let i = 0; i < 4; i += 1) assert.equal(s.rows[i].noAct.state, 2);
  const bgAge = s.chrome.bg.age;
  assert.equal(m.cancel().repeat, true, 'a second Cancel is a timing no-op');
  assert.equal(m.snapshot().chrome.bg.age, bgAge);
  assert.ok(!m.tick(9).some((e) => e.type === 'close'));
  const close = m.tick(1);
  assert.equal(close.length, 1);
  assert.equal(close[0].type, 'close');
  assert.deepEqual(close[0].verdict, { via: 'SetIngameState(0)', setDead: false, setIngameState: 0, callback: false });
  assert.equal(close[0].pump, 28, 'settle 13 + 5 + Cancel, bg state 2 ends on the 10th pump @T 0x1c9f8c');
  assert.equal(m.phase, 'closed');
  assert.equal(m.snapshot().chrome.bg.shown, false);
  assert.deepEqual(m.tick(3), []);
  assert.equal(m.cancel().refusal, 'rop6-ui-ingamemenu-dead');
  assert.equal(m.tapRow(1).refusal, 'rop6-ui-ingamemenu-dead');
  // Verdict table: IngameMain state 2/3 (and a callback / no IngameMain) -> SetDead.
  for (const st of [2, 3, null, 'callback']) {
    const mm = createRoP6InGameMenu(st === 'callback' ? { closeCallback: true } : { ingameState: st });
    mm.settle(); mm.cancel(); mm.tick(10);
    assert.equal(mm.verdict.via, 'SetDead', `ingameState ${String(st)} -> SetDead`);
    assert.equal(mm.verdict.setIngameState, null);
  }
  for (const st of [0, 1, 5]) {
    const mm = createRoP6InGameMenu({ ingameState: st });
    mm.settle(); mm.cancel(); mm.tick(10);
    assert.equal(mm.verdict.setIngameState, 0, `ingameState ${st} -> SetIngameState(0)`);
  }
  // Cancel during the appear: no Touch ever appears, the close still lands.
  const m2 = createRoP6InGameMenu();
  m2.tick(2);
  m2.cancel();
  assert.ok(!m2.tick(9).some((e) => e.type === 'touch-shown'));
  assert.ok(!m2.tick(0).some((e) => e.type === 'close'));
  const cl = m2.tick(1);
  assert.ok(cl.some((e) => e.type === 'close'));
});

test('P6-C26: tapLive on real form-17 bytes — the rail stays live over the open child', () => {
  const ms = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16], ingameState: 4 });
  assert.equal(ms.initialMode, 0);
  assert.equal(ms.menu.child, 0);
  // Row 2 centre (62,436), from anchored rect (-4,372,132,128): Touch still hidden -> the child gets it.
  assert.deepEqual(ms.tapLive(62, 436), { kind: 'child', mode: 0 });
  // The Cancel twin is shown from the open, but m_sgCancelBtn is still in its
  // appear (state 0): the base takes the tap and nothing runs (@T 0x246ef6-0x246f0c).
  const early = ms.tapLive(60, 2);
  assert.equal(early.kind, 'cancel');
  assert.deepEqual(early.press, { consumed: true, pressed: false, blocked: 'sprite-state', state: 0, sound: null });
  assert.equal(ms.menu.phase, 'open');
  ms.menu.tick(13);
  const r = ms.tapLive(62, 436);
  assert.equal(r.kind, 'row');
  assert.equal(r.mode, 2);
  assert.equal(r.change.changed, true);
  assert.equal(r.change.sound, 'ingame_menu_left_tab');
  assert.deepEqual(ms.tapLive(640, 400), { kind: 'child', mode: 2 });
  const again = ms.tapLive(62, 436);
  assert.equal(again.kind, 'row', 'the row wins over the child (base-first HitTest @T 0x1c9dd8-e2)');
  assert.equal(again.change.blocked, 'transition');
  // A Cancel tap arms m_sgCancelBtn 3 -> 5: the linked sound plays now and the
  // OnAction runs at the end of state 5, one pump later (ProcessTick @T 0x246ea0-c4).
  const c = ms.tapLive(60, 2);
  assert.equal(c.kind, 'cancel');
  assert.deepEqual(c.press, { consumed: true, pressed: true, sound: 'ingame_menu_close_btn', linked: 'm_pnlTouch_CancelBtn', actionIn: 1 });
  assert.equal(ms.menu.phase, 'open', 'the OnAction has not run yet');
  // CS(5) hid the twin (@T 0x246ce2-f2): a second tap on the band reaches the open child.
  assert.deepEqual(ms.tapLive(60, 2), { kind: 'child', mode: 2 });
  const ev = ms.menu.tick(1).find((e) => e.type === 'cancel');
  assert.ok(ev, 'm_sgCancelBtn__OnAction ran at the state-5 end');
  assert.equal(ev.childDisappear, 2);
  assert.equal(ms.menu.phase, 'closing');
  // HitTest has no phase check and Cancel keeps [0x1dc] (@T 0x1c9de4-f4,
  // @T 0x1c9ad2-dc): a base miss still reaches the disappearing child, whose
  // own gates decide (CharacterMenu's handlers wait for its fade, @T 0x1d2570-76).
  assert.deepEqual(ms.tapLive(62, 568), { kind: 'child', mode: 2, closing: true }, 'Cancel hid the row Touch: the child gets it');
  assert.deepEqual(ms.tapLive(60, 2), { kind: 'child', mode: 2, closing: true }, 'the Cancel twin stays hidden (CS(2))');
  assert.ok(!ms.menu.tick(9).some((e) => e.type === 'close'));
  assert.ok(ms.menu.tick(1).some((e) => e.type === 'close'), 'bg state 2 ends 10 pumps after the OnAction pump');
  assert.deepEqual(ms.tapLive(60, 2), { kind: 'dead' });
  const ms1 = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16], createArg: 1 });
  assert.equal(ms1.initialMode, 1);
  ms1.menu.settle();
  assert.equal(ms1.tapLive(62, 172).kind, 'child', 'row 0 Touch never shows with createArg 1');
  assert.ok(ms.chrome.saveArt && Number.isInteger(ms.chrome.saveArt.w));
  assert.ok(ms.chrome.loadArt && Number.isInteger(ms.chrome.loadArt.w));
});

test('P6-C26: the kept child takes base misses for all 10 close pumps (HitTest has no phase check)', () => {
  assert.match(ROP6_INGAMEMENU_DEVICE.hitTest, /no phase check/);
  assert.match(ROP6_INGAMEMENU_DEVICE.closingChild, /0x1c082c/);
  // Mission (mode 0): m_pnlHintArea's OnKeypress goes straight to
  // ScrollContainer::InputProc (@T 0x1c082c -> @T 0x1f1778), so the hint list
  // still drags while the menu closes; the device routes the miss to it.
  const ms = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16], ingameState: 4 });
  ms.menu.settle();
  assert.deepEqual(ms.tapLive(577, 547), { kind: 'child', mode: 0 });
  const b = ms.menu.backKey();
  assert.equal(b.cancel.childDisappear, 0, 'the back key runs the Cancel OnAction directly (@T 0x1c9e64-6a)');
  assert.equal(ms.menu.phase, 'closing');
  assert.equal(ms.menu.child, 0, '[0x1dc] kept');
  const routes = [];
  let closeAt = null;
  for (let pump = 1; pump <= 10 && closeAt === null; pump += 1) {
    routes.push(ms.tapLive(577, 547));
    if (ms.menu.tick(1).some((e) => e.type === 'close')) closeAt = pump;
  }
  assert.equal(closeAt, 10, 'CloseCheck 10 pumps after the OnAction');
  assert.equal(routes.length, 10);
  assert.ok(routes.every((r) => r.kind === 'child' && r.mode === 0 && r.closing === true), JSON.stringify(routes));
  assert.deepEqual(ms.tapLive(577, 547), { kind: 'dead' }, 'SetIngameState(0) tore the form down');
  // The row bands too: Cancel hid every row Touch (@T 0x1c9ac2), so a row point is a child miss.
  const ms2 = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16] });
  ms2.menu.settle();
  assert.equal(ms2.menu.rowTouchShown(3), true, 'row 3 (y 504..631) takes the point while open');
  ms2.menu.backKey();
  assert.equal(ms2.menu.rowTouchShown(3), false);
  assert.deepEqual(ms2.tapLive(62, 597), { kind: 'child', mode: 0, closing: true });
});

test('P6-C26: the router honours the saved createArg (mode-0 gate + the Option [0x56c] bottom bar)', () => {
  assert.equal(mountRoP6MenuScreen(byId(17), { formBytes: blobs[16], createArg: 1 }).openMode(0, routerDeps()).refusal,
    'rop6-ui-ingamemenu-mode0-unavailable');
  // The instance's [0x1bc] is the only source (Create strb @T 0x1ca5fe, the
  // __Init avail loop @T 0x1ca2b0-d0): a deps value never re-gates a mounted menu.
  const m0 = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16] }).openMode(0, routerDeps({ createArg: 1 }));
  assert.equal(m0.refusal, undefined, 'the mount createArg (0) wins over the deps value (1)');
  assert.notEqual(m0.screen, null);
  assert.equal(m0.formId, 18);
  assert.equal(typeof m0.screen.tap, 'function', 'the Mission screen is mounted');
  assert.equal(roP6InGameMenuOpenMode(0, routerDeps({ createArg: 1 })).refusal, 'rop6-ui-ingamemenu-mode0-unavailable',
    'a direct router call still honours deps.createArg');
  // Row 4: OptionMenu::Create(1, [0x1bc]) (@T 0x1ca3de-e8) stores [0x56c]
  // (@T 0x1ccf20) and __ShowCommonUI (@T 0x1cc638-3e) runs the in-game leg
  // (@T 0x1cc6ea: left DefaultBtn + MainMenuBtn) only when it is 0; else the
  // standalone-shaped leg (@T 0x1cc640-9e: DefaultBtn_Center alone). Each probe
  // lies in one rect only: left (420,699), centre (700,699), MainMenu (900,699).
  const fresh9 = Uint8Array.from([1, 1, 0, 1, 50, 60, 100, 0, 0]);
  const opt = (createArg, soundTab = true) => {
    const o = mountRoP6MenuScreen(byId(17), { formBytes: blobs[16], createArg }).openMode(4, routerDeps({ option9: fresh9 })).screen;
    if (soundTab) o.tap(400, 40);
    return o;
  };
  const probe = (createArg, x, y, soundTab = true) => opt(createArg, soundTab).tap(x, y).intents.map((i) => `${i.type}:${i.kind}`);
  assert.deepEqual(probe(0, 420, 699), ['option-popup-open:default-sound'], 'createArg 0: the left DefaultBtn');
  assert.deepEqual(probe(0, 700, 699), [], 'createArg 0: no centre default');
  assert.deepEqual(probe(0, 900, 699), ['option-popup-open:exit-main'], 'createArg 0: MainMenuBtn exits to the main menu');
  assert.deepEqual(probe(1, 420, 699), [], 'createArg 1: the left DefaultBtn is hidden');
  assert.deepEqual(probe(1, 700, 699), ['option-popup-open:default-sound'], 'createArg 1: DefaultBtn_Center');
  assert.deepEqual(probe(1, 900, 699), [], 'createArg 1: MainMenuBtn is hidden');
  assert.deepEqual(probe(1, 750, 690), ['option-popup-open:default-sound'], 'createArg 1: (750,690) is the centre default, never exit-main');
  assert.deepEqual(probe(1, 700, 699, false), ['option-popup-open:default-game'], 'createArg 1, game tab');
  // The paint reads the same leg from the snapshot (as the host calls it, paint({mode:'ingame'})).
  const bar = /^m_sg(DefaultBtn|DefaultBtn_Center|MainMenuBtn)$/;
  const states = (o) => Object.fromEntries(o.paint({ mode: 'ingame' })
    .filter((op) => op.t === 'sprite-state' && bar.test(op.name)).map((op) => [op.name, [op.visible, op.state]]));
  const boxes = (o) => o.paint({ mode: 'ingame', debugMarkers: true })
    .filter((op) => op.t === 'marker' && /^(defaultBtn|defaultCenter|mainMenu)-touch-box/.test(op.cite)).map((op) => op.cite.split('-touch-box')[0]);
  assert.deepEqual(states(opt(0)), { m_sgDefaultBtn: [true, 1], m_sgDefaultBtn_Center: [false, 0], m_sgMainMenuBtn: [true, 1] });
  assert.deepEqual(boxes(opt(0)), ['defaultBtn', 'mainMenu']);
  assert.deepEqual(states(opt(1)), { m_sgDefaultBtn: [false, 0], m_sgDefaultBtn_Center: [true, 1], m_sgMainMenuBtn: [false, 0] },
    'createArg 1 paints the centre default and no MainMenuBtn');
  assert.deepEqual(boxes(opt(1)), ['defaultCenter']);
  assert.equal(opt(1).screen.snapshot().createArg, 1);
  assert.equal(opt(0).screen.snapshot().createArg, 0);
});

test('P6-C26: the linked Cancel/Save/Load twins follow their sprites (ChangeState [sg+0x74] legs)', () => {
  // Shipped bytes: the three sprites carry idWord bit22 ([sg+0x74], Construct
  // @T 0x24703e-42), name their twin at record +0x28 and a sound at +0x2c;
  // no row sprite links anything.
  const form17 = byId(17);
  const els = rop6UiFormElements(blobs[16], UIINFO, form17);
  const byOff = new Map(els.map((e) => [e.offset, e]));
  const regByOff = new Map(form17.regOrder.map((c) => [c.offset, c]));
  const sounds = rop6LinkedUiSounds(form17, blobs[16], UIINFO);
  for (const [which, L] of Object.entries(ROP6_INGAMEMENU_LINKS)) {
    assert.equal(byOff.get(L.sprite).name, L.spriteName, `${which} sprite @${L.sprite}`);
    assert.equal(byOff.get(L.sprite).linkName, L.twinName, `${which} linked twin name (record +0x28)`);
    assert.equal(byOff.get(L.twin).name, L.twinName, `${which} twin @${L.twin}`);
    assert.equal(byOff.get(L.twin).id16, L.id16);
    assert.equal((regByOff.get(L.sprite).idWord >>> 22) & 1, 1, `${which} sprite idWord bit22`);
    assert.equal(sounds.get(L.twinName), L.sound, `${which} linked sound (record +0x2c)`);
  }
  for (const b of ROP6_INGAMEMENU_SPRITE_BLOBS) {
    assert.equal(byOff.get(b.act).linkName, null, `mode ${b.mode} Act links nothing`);
    assert.equal(byOff.get(b.noAct).linkName, null, `mode ${b.mode} NoAct links nothing`);
  }
  assert.match(ROP6_INGAMEMENU_DEVICE.pair, /0x249bca/);
  assert.match(ROP6_INGAMEMENU_DEVICE.press, /0x246f64/);

  // createArg 0 (HUD): the Cancel twin is live from the open (the Construct
  // CS(0) predates the pairing), the Save/Load twins are hidden by __Init.
  const m = createRoP6InGameMenu({ ingameState: 4 });
  assert.deepEqual(m.snapshot().touch, { cancel: true, save: false, load: false });
  assert.deepEqual(m.press('cancel'), { consumed: true, pressed: false, blocked: 'sprite-state', state: 0, sound: null },
    'appear (state 0): the press gate fails, the tap is swallowed (@T 0x246ef6-0x246f0c)');
  assert.deepEqual(m.press('save'), { consumed: false, refusal: 'rop6-ui-ingamemenu-save-touch-hidden' });
  assert.deepEqual(m.backKey(), { consumed: true, cancel: null, blocked: 'sprite-state', state: 0 },
    'OnProc_BackButton needs m_sgCancelBtn in state 1 (@T 0x1c9e44-48)');
  assert.throws(() => m.press('mission'), (e) => e.code === 'rop6-ui-bad-ingamemenu-link');
  m.tick(8);
  assert.equal(m.linkTouchShown('save'), false);
  m.tick(1); // pump 9: the Cancel/Save/Load appear ends -> ChangeState(1) shows each twin (@T 0x246d1c-30)
  assert.deepEqual(m.snapshot().touch, { cancel: true, save: true, load: true });
  m.settle();
  // Save: press 3 -> release-inside 5 hides the twin and plays the sound now;
  // the OnAction (StartNetwork 0x24) comes at the end of state 5, 5 pumps later.
  assert.deepEqual(m.press('save'), { consumed: true, pressed: true, sound: 'ingame_menu_save_btn', linked: 'm_pnlTouch_SaveBtn', actionIn: 5 });
  assert.equal(m.linkTouchShown('save'), false, 'CS(5) hides the twin (@T 0x246ce2-f2)');
  assert.equal(m.snapshot().chrome.save.state, 5);
  assert.ok(!m.tick(4).some((e) => e.type === 'save'));
  assert.ok(m.tick(1).some((e) => e.type === 'save'), 'm_sgSaveBtn__OnAction at the state-5 end (@T 0x246ea0-c4)');
  assert.equal(m.linkTouchShown('save'), true, 'the CS(1) before the OnAction re-shows the twin');
  assert.equal(m.snapshot().chrome.save.state, 1);
  assert.equal(m.phase, 'open', 'Save leaves the menu open');
  assert.equal(m.press('load').actionIn, 5);
  assert.ok(m.tick(5).some((e) => e.type === 'load'));
  // Cancel by touch: the OnAction runs one pump after the tap; its CS(2) on
  // m_sgCancelBtn and the shown Save/Load sprites hides all three twins.
  assert.equal(m.press('cancel').actionIn, 1);
  const ce = m.tick(1);
  assert.ok(ce.some((e) => e.type === 'cancel' && e.via === 'touch' && e.childDisappear === 0 && e.repeat === false));
  assert.deepEqual(m.snapshot().touch, { cancel: false, save: false, load: false });
  assert.equal(m.press('cancel').refusal, 'rop6-ui-ingamemenu-cancel-touch-hidden');
  assert.equal(m.backKey().cancel, null, 'm_sgCancelBtn is in state 2 now: the back key does nothing');
  assert.equal(m.tick(10).filter((e) => e.type === 'close').length, 1);

  // createArg 1: the Save/Load sprites are hidden, never tick, and their twins never show.
  const m1 = createRoP6InGameMenu({ createArg: 1 });
  m1.settle();
  assert.deepEqual(m1.snapshot().touch, { cancel: true, save: false, load: false });
  // A Save still in state 5 when Cancel runs never fires (Cancel's CS(2) replaces it).
  const m2 = createRoP6InGameMenu();
  m2.settle();
  m2.press('save');
  assert.notEqual(m2.backKey().cancel, null, 'back key: the direct OnAction (@T 0x1c9e64-6a)');
  const after = m2.tick(12);
  assert.ok(!after.some((e) => e.type === 'save'));
  assert.ok(after.some((e) => e.type === 'close'));
  // The earliest reachable Cancel (back key at pump 9) interrupts the row reveals 1..4.
  const m3 = createRoP6InGameMenu();
  assert.ok(m3.tick(9).some((e) => e.type === 'touch-shown' && e.mode === 0));
  assert.equal(m3.backKey().cancel.childDisappear, 0);
  const rest = m3.tick(10);
  assert.ok(!rest.some((e) => e.type === 'touch-shown'), 'rows 1..4 never reveal after Cancel');
  assert.ok(rest.some((e) => e.type === 'close' && e.pump === 19), 'close 10 pumps after the pump-9 back key');

  // Real form-17 bytes: the Save twin (anchored (1164,0,120,120)) and the Load
  // twin ((1061,0,120,120)) go live at pump 9 when createArg is 0.
  const ms = mountRoP6MenuScreen(form17, { formBytes: blobs[16] });
  assert.deepEqual(ms.tapLive(1224, 60), { kind: 'child', mode: 0 }, 'twin hidden before the appear end');
  ms.menu.tick(9);
  const sv = ms.tapLive(1224, 60);
  assert.equal(sv.kind, 'save');
  assert.equal(sv.hit, ROP6_INGAMEMENU_LINKS.save.twin);
  assert.equal(sv.press.sound, 'ingame_menu_save_btn');
  const ld = ms.tapLive(1121, 60);
  assert.equal(ld.kind, 'load');
  assert.equal(ld.press.pressed, true);
  assert.equal(ms.tapMenu(1224, 60).hit, null, 'the history-free QA view keeps the __Init state');
  const msArg1 = mountRoP6MenuScreen(form17, { formBytes: blobs[16], createArg: 1 });
  msArg1.menu.settle();
  assert.deepEqual(msArg1.tapLive(1224, 60), { kind: 'child', mode: 1 }, 'createArg 1: Save/Load never go live');
});

test('P6-C26: Show(1) on a hidden SelEffect restarts its loop (cflUiSpriteGroup::Show @T 0x246dc8)', () => {
  // Shipped bytes: only the five SelEffects have a slot-0 record that resolves
  // no sprite (0xffff/0xffff), so only they take Show's ChangeState(1) leg.
  const none = (off) => {
    const s0 = roP6SpriteSlots7(blobs[16], off)[0];
    return s0.set === 0xffff && s0.data === 0xffff;
  };
  const C = ROP6_INGAMEMENU_CHROME_BLOBS;
  assert.deepEqual({ bg: none(C.bg), cancelArt: none(C.cancelArt), save: none(C.saveArt), load: none(C.loadArt) },
    { bg: ROP6_INGAMEMENU_SLOT0_NONE.bg, cancelArt: ROP6_INGAMEMENU_SLOT0_NONE.cancelArt, save: ROP6_INGAMEMENU_SLOT0_NONE.save, load: ROP6_INGAMEMENU_SLOT0_NONE.load });
  for (const b of ROP6_INGAMEMENU_SPRITE_BLOBS) {
    assert.equal(none(b.act), ROP6_INGAMEMENU_SLOT0_NONE.act, `act ${b.mode}`);
    assert.equal(none(b.noAct), ROP6_INGAMEMENU_SLOT0_NONE.noAct, `noAct ${b.mode}`);
    assert.equal(none(b.sel), ROP6_INGAMEMENU_SLOT0_NONE.sel, `sel ${b.mode}`);
  }
  assert.equal(ROP6_INGAMEMENU_SLOT0_NONE.sel, true);
  assert.match(ROP6_INGAMEMENU_DEVICE.show, /0x246dc8/);
  // Mode 0 -> 2 -> 0: Sel0 loops (age grows), is hidden by __ChangeMode (age
  // frozen: a hidden group does not tick), then NoAct0's state-4 end re-shows
  // it. Show(1) from hidden runs CS(0) (slot 0 none) + CS(1): a FRESH loop at
  // cut 0, ticked once more in the same pump because the container walk is
  // forward (cflUiContainer::ProcessTick @T 0x24345a-7a; Sel0 @932 follows
  // NoAct0 @272) — age 1, not the frozen age + 1.
  const m = createRoP6InGameMenu();
  m.settle();
  m.tick(20);
  const before = m.snapshot().rows[0].sel;
  assert.equal(before.shown, true);
  assert.ok(before.age > 1, 'Sel0 has been looping');
  assert.equal(m.tapRow(2).changed, true);
  m.tick(5);
  const hidden = m.snapshot().rows[0].sel;
  assert.equal(hidden.shown, false);
  assert.equal(hidden.age, before.age, 'a hidden Sel does not tick (@T 0x246e1c-1e)');
  m.tick(7);
  assert.equal(m.tapRow(0).changed, true);
  const ev = m.tick(5);
  assert.ok(ev.some((e) => e.type === 'act-steady' && e.mode === 0));
  const s = m.snapshot().rows[0];
  assert.deepEqual(s.sel, { shown: true, state: 1, age: 1 }, 're-shown Sel0 restarts its loop (@T 0x246dfa / @T 0x246e04-0c)');
  assert.deepEqual(s.act, { shown: true, state: 1, age: 1 }, 'Act0: Show(1) CS(0) then CS(1) — the same end state as before');
  // The first reveal (Sel hidden since __Init, never ticked) is unchanged.
  const f = createRoP6InGameMenu();
  f.tick(9);
  assert.deepEqual(f.snapshot().rows[0].sel, { shown: true, state: 1, age: 1 });
});

test('P6-C26: m_pnlArtworkScreen (@2772) — the embedded collection\'s artwork takes every tap and the back key', () => {
  // Shipped bytes: the form's LAST element, top level, full frame, authored
  // hidden + touchable (0xc001); the InGameMenu binds it at [0x134].
  const form17 = byId(17);
  const last = form17.regOrder[form17.regOrder.length - 1];
  assert.equal(last.offset, ROP6_INGAMEMENU_CHROME_BLOBS.artworkScreen);
  assert.equal(last.id16, 37);
  assert.equal(last.idWord >>> 0, 0xc001);
  assert.equal(form17.children[form17.children.length - 1].offset, last.offset, 'the last top-level child too (drawn last)');
  const el = rop6UiFormElements(blobs[16], UIINFO, form17).find((e) => e.offset === last.offset);
  assert.equal(el.name, 'm_pnlArtworkScreen');
  assert.match(ROP6_INGAMEMENU_DEVICE.artwork, /0x1bb016/);
  assert.match(ROP6_INGAMEMENU_DEVICE.back, /0x1bb5cc/);
  assert.match(ROP6_INGAMEMENU_DEVICE.hitTest, /0x2436fe/);

  // Model: only the open Collection child (mode 3) can show it; the back key
  // then delegates to CollectionMenu::OnProc_BackButton (no Cancel).
  const m = createRoP6InGameMenu({ ingameState: 4 });
  m.settle();
  assert.equal(m.artworkScreen, false);
  assert.deepEqual(m.setArtworkScreen(true), { shown: false, refusal: 'rop6-ui-ingamemenu-artwork-needs-collection' });
  assert.equal(m.tapRow(3).changed, true);
  m.tick(5);
  assert.deepEqual(m.setArtworkScreen(true), { shown: true });
  assert.equal(m.snapshot().artwork, true);
  assert.deepEqual(m.backKey(), { consumed: true, cancel: null, delegate: 'collection' },
    'OnProc_BackButton: [0x134] shown -> Singleton<CollectionMenu> vtbl+0x15c (@T 0x1c9e2e-36, @T 0x1c9e52-62)');
  assert.equal(m.phase, 'open', 'the delegate leg never runs the Cancel OnAction');
  assert.deepEqual(m.setArtworkScreen(false), { shown: false });
  assert.notEqual(m.backKey().cancel, null, 'artwork gone: the back key runs Cancel again (m_sgCancelBtn in state 1)');
  assert.equal(m.setArtworkScreen(true).refusal, 'rop6-ui-ingamemenu-artwork-needs-collection', 'closing: no artwork can open');

  // Real form-17 bytes: while the artwork is up every point resolves to the
  // panel — rail, Cancel, Save/Load and the child are all unreachable.
  const ms = mountRoP6MenuScreen(form17, { formBytes: blobs[16], ingameState: 4 });
  ms.menu.settle();
  assert.equal(ms.tapLive(62, 568).change.to, 3, 'row 3 opens the Collection');
  ms.menu.tick(5);
  assert.equal(ms.menu.setArtworkScreen(true).shown, true);
  const art = { kind: 'artwork', hit: 2772, activated: true, mode: 3 };
  assert.deepEqual(ms.tapLive(62, 436), art, 'a rail tap does not switch modes');
  assert.equal(ms.menu.curMode, 3);
  assert.deepEqual(ms.tapLive(60, 2), art, 'the Cancel band is covered');
  assert.equal(ms.menu.snapshot().chrome.cancelArt.state, 1, 'nothing armed m_sgCancelBtn');
  assert.deepEqual(ms.tapLive(1224, 60), art, 'the Save twin is covered');
  assert.deepEqual(ms.tapLive(640, 400), art, 'the child is unreachable');
  assert.notEqual(ms.tapMenu(640, 400).hit, 2772, 'the history-free QA view keeps the panel hidden');
  assert.equal(ms.menu.backKey().delegate, 'collection');
  ms.menu.setArtworkScreen(false); // OnDraw_ArtworkScreen hid it at fade 0 (@T 0x1b8136-58)
  const r = ms.tapLive(62, 436);
  assert.equal(r.kind, 'row');
  assert.equal(r.change.to, 2, 'the rail is live again');
});
});
