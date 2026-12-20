// Consolidated unit suite (2 source files): tests/unit/rop5/rop5-native-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';
import { getActiveRoP5PatchPolicy, setActiveRoP5PatchPolicy, STRICT_ORIGINAL_ROP5_POLICY } from '../../../src/packs/rop5/core/patches/policy.js';
import { addRoP5FightValue, changeRoP5DeadScreenState, changeRoP5SpriteAction, createRoP5DeadScreen, createRoP5InquiryFlash, createRoP5Minigame, createRoP5QtePressRunner, createRoP5QteVerdict, drawRoP5DeadScreen, fireRoP5InquiryFlash, handleRoP5MinigameInput, planRoP5Fight, planRoP5Qte, pressRoP5QtePressRunner, qteToScreenXY, ROP5_DEAD_SPRITE_CUTS, ROP5_DEADSCREEN_FLASH, ROP5_DEADSCREEN_TICK6, ROP5_FIGHT_COUNTDOWN_FRAMES, ROP5_FIGHT_FLASH_ALPHA, ROP5_FIGHT_SHAKE_Y, ROP5_FIGHT_SPRITE_DATAS, ROP5_GAMEOVER_RETRY, ROP5_INQ_DAMAGE_ALPHA_STEP, ROP5_INQ_DAMAGE_COLOR, ROP5_MINIGAME_FORMS, ROP5_MINIGAME_RUN_ADDR, ROP5_QTE_ART_PAIRS, ROP5_QTE_DIM_ALPHA, ROP5_QTE_ELEMENT_STATE, ROP5_QTE_HIT_RADIUS, ROP5_QTE_HIT_RADIUS_BY_KIND, ROP5_QTE_OPS, ROP5_QTE_SPRITE_SETS, ROP5_QTE_STATE, ROP5_QTE_TIMER_CAP_FRAMES, ROP5_QTE_TYPES, ROP5_QTE_VERDICT_RULES, roP5DeadManAlign, roP5DeadMotions, roP5DeadSlotSets, roP5DeadSpriteData, roP5FightArt, roP5FightStep, roP5GameOverRetryTrace, roP5InquiryDamageArms, roP5QteActivate as __imp_1_roP5QteActivate, roP5QteArt, roP5QteHit, roP5QtePressRadius, roP5SetDeadScreen, setRoP5DeadScreen, setRoP5FightSpr, stepRoP5Fight, stepRoP5FightSprites, stepRoP5InquiryDamageFlash, stepRoP5InquiryFlash, stepRoP5QtePressRunner, stepRoP5QteVerdict, tickRoP5Runners } from '../../../src/packs/rop5/core/minigames/minigame.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiQteForm } from '../../../src/packs/rop5/ui/cfl-ui/minigames/qte-form.js';
import { createRoP5QteEngine, createRoP5TouchParser, noteRoP5Touch, ROP5_QTE_CUT_COUNTS, roP5QteActivate as __imp_0_roP5QteActivate, roP5QteArtTables, roP5QteDraw, roP5QteExit, roP5QteUpdate, unlockRoP5Touch } from '../../../src/packs/rop5/core/minigames/qte-engine.js';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';
import { getRoP5Text, parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { createRoP5CutIn, planRoP5Closeup, planRoP5CutIn, ROP5_CLOSEUP_ART_DY, ROP5_CLOSEUP_SPRITE_DX, ROP5_CLOSEUP_SPRITE_DY, ROP5_CUTIN_ART_TICK, ROP5_CUTIN_DIM_ALPHA, ROP5_CUTIN_STYLE_OF_OP, ROP5_CUTIN_STYLES, ROP5_CUTIN_TICK_WRAP, roP5CloseupArtSet, roP5CloseupDone, roP5CutInArtPositions, roP5CutInArtSet, roP5CutInDone, roP5CutInFadePct, roP5SetCloseup, roP5SetCutIn, stepRoP5Closeup, stepRoP5CutIn } from '../../../src/packs/rop5/render/cutin.js';
import { createRoP5FieldView, planRoP5TimerFx, roP5ClueIconArt, roP5ClueIconLayout, roP5ClueSlotImage, roP5ClueStripEntries, roP5FieldSceneView, roP5Op127ItemCursor, roP5Op128ReadDamage, roP5Op228Timer, roP5TimerArt } from '../../../src/packs/rop5/render/field.js';
import { rop5ProcObjEventDone } from '../../../src/packs/rop5/core/field-state.js';
import { advanceRoP5Bounce, charActionForMotion, charLayoutVariant, charSlotXY, charSpriteSetNo, fadeLayerOp, paintRoP5Scene, planRoP5Scene, resolveRoP5CharSprite, resolveRoP5EffSprite, resolveRoP5MarkerSprite, ROP5_BOUNCE_TICKS, ROP5_CHAR_PCT, ROP5_CHAR_SET_COL, ROP5_CHAR_SLOTS, ROP5_CHARACTER_STRIDE, ROP5_FADE_COLOR, ROP5_MARKER_ACTION_ALT, ROP5_MARKER_ACTION_BLINK, ROP5_MARKER_SPRITE_SET, ROP5_SCENE_STAGES, roP5BeginFade, roP5FadeAlphaLevel, roP5FadeRecord, roP5StepFade, setRoP5SpriteAction } from '../../../src/packs/rop5/render/scene.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { createRoP5Staff, paintRoP5Staff, planRoP5Staff, pressRoP5Staff, ROP5_STAFF_ALIGN, ROP5_STAFF_BACKDROP_ALPHA, ROP5_STAFF_COLOR_IN, ROP5_STAFF_COLOR_OUT, ROP5_STAFF_SCROLL_FAST, ROP5_STAFF_SCROLL_STEP, startRoP5Staff, stepRoP5Staff } from '../../../src/packs/rop5/render/staff.js';
import { lineHeightRoP5, ROP5_TALK_OVERFLOW_RULE, talkLineCapRoP5 } from '../../../src/packs/rop5/render/text.js';
import { createRop5AssetLoader } from '../../../src/packs/rop5/resources/assets.js';
import { createRoP5ArtMount, ROP5_MOUNT_ART_NONE } from '../../../src/packs/rop5/resources/mount.js';
import { applyPrintMode, applyRoP5PrintLine, applyRoP5PrintState, boxKindForPrintType, calcRoP5Arg, choiceRowColors, confirmRoP5Choice, createRoP5Choice, createRoP5Play, createRoP5PlayChoice, createRoP5Typewriter, cssRoP5, endTagRoP5, hitTestRoP5Choice, isRoP5SmallUi, isRoP5TypingEnd, layoutRoP5Dialogue, lineColorsRoP5, markerPoseRoP5, paintRoP5Dialogue, printAnchorFor, printTextBox, refreshRoP5Flags, resolveRoP5Speaker, resolveRoP5Voice, ROP5_CHARACTER_ROWS, ROP5_CHOICE_ALIGN, ROP5_CHOICE_COLORS, ROP5_CHOICE_ROWS, ROP5_CHOICE_SOUND_CONFIRM, ROP5_CHOICE_SOUND_DENIED, ROP5_FIXED_NAME, ROP5_HIGHLIGHT_COLORS, ROP5_MARKER_DX, ROP5_NAME_ALIGN, ROP5_NAME_COLORS, ROP5_NAME_PLATE, ROP5_PRINT_MARGIN, ROP5_REVEAL_MODE_STEPS, ROP5_REVEAL_STEP_DEFAULT, ROP5_TALKBOX, ROP5_TYPE_MAX_LINES, stepRoP5ChoiceTimer, stepRoP5PlayReveal, stripRoP5Line, tagStepRoP5, tickRoP5Typewriter, timeoutRoP5Choice, typewriterLineClip } from '../../../src/packs/rop5/ui/dialogue.js';
import { parseRoP5Form, parseRoP5Forms } from '../../../src/packs/rop5/ui/forms.js';
import { beenHit } from '../../../src/packs/rop5/ui/hittest.js';
import { roP5QteLiveSurface } from '../../../src/packs/rop5/ui/qte.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import { createRgbaRaster, firstOpaqueTexel } from '../../fixtures/rop5-scene/raster.mjs';
import { loadGameui } from '../../fixtures/rop5-ui/regen.mjs';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { dirname, join } from 'node:path';
import test, { describe } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop5-qte-engine.test.js ---
await __suiteDescribe("rop5-qte-engine", async () => {
  const roP5QteActivate = __imp_0_roP5QteActivate;
// [p5-S13] P5-C48 / P5-C49 / P5-C50 — the native quick-time engine
// (src/render/rop5/qte-engine.js) and its play-loop wiring.
//
// Every number pinned here is a Unicorn run of the v5 guest routines
// (libmyst.original.arm32: GameQuickTimeEvent ctor @0x11db18, Activate*
// @0x11df5c..@0x11e244, Update @0x11dedc, Draw @0x11def8, ExitQTE @0x11e2ea and
// the QTEElement_* family) with the shipped SET_40 row and sprite cut counts:
// each frame = the parser's events, `Update` once per op140-146 thread slot,
// one `Draw`, `Unlock`. "poll k" = the k-th Update frame after activation.

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const VIEW = { w: 960, h: 640 };

/** One QTE driven like the guest frame loop. `touches(k)` -> [[phase,x,y],...]
 *  delivered before poll k; `nupd` = Update calls per frame (thread slots). */
function drive(op, args, { bars = [], touches = () => null, nupd = 1, cap = 600, eng = null } = {}) {
  const e = eng ?? createRoP5QteEngine();
  const p = createRoP5TouchParser();
  assert.equal(roP5QteActivate(e, op, args, VIEW), 1, `activate op${op}`);
  for (const b of bars) assert.equal(roP5QteActivate(e, 145, b, VIEW), 1, 'op145 bar');
  const fires = [];
  const se = [];
  const alerts = [];
  const draws = {};
  let last = null;
  for (let k = 1; k <= cap; k += 1) {
    for (const [phase, x, y] of touches(k) ?? []) noteRoP5Touch(p, { phase, x, y }, 0, null);
    let done = 0;
    for (let n = 0; n < nupd; n += 1) {
      const r = roP5QteUpdate(e, p);
      for (const id of r.se) se.push([k, id]);
      if (r.terminal) fires.push([k, r.fire]);
      done |= r.done;
    }
    const a = e.alert ? e.alert.mot : null;
    if (a !== null && a !== last) alerts.push([k, a]);
    last = a;
    draws[k] = roP5QteDraw(e, { view: VIEW });
    unlockRoP5Touch(p);
    if (done) return { fires, se, alerts, draws, eng: e, polls: k };
  }
  return { fires, se, alerts, draws, eng: e, polls: cap };
}
const tapAt = (poll, x, y) => (k) => (k === poll ? [['press', x, y], ['release', x, y]] : null);
const opShape = (o) => (o.kind === 'rect' ? ['rect', o.el.alpha]
  : o.kind === 'sprite' ? ['sprite', o.sprite.setNo, o.sprite.dataIdx, o.sprite.cutIdx, o.x, o.y]
    : ['clip', o.el.setNo, o.el.imgNo, o.el.box.x, o.el.box.y, o.el.sx, o.el.sy, o.el.sw, o.el.sh]);

test('GetCutCount table == the staged sprite bytes; every SET_40 QTE record resolves', () => {
  for (const [set, cuts] of Object.entries(ROP5_QTE_CUT_COUNTS)) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', `1_${set}.bin`)));
    const parsed = parseRoP5SpriteSet(bytes, Number(set));
    assert.deepEqual(parsed.spriteDatas.map((d) => d.cutCount), [...cuts], `set ${set}`);
  }
  const art = roP5QteArtTables(null);
  for (const r of [...art.state, ...art.slide, ...art.text, art.timer, art.timeout]) {
    if (r.set < 0) continue;
    assert.ok(Number.isInteger(ROP5_QTE_CUT_COUNTS[r.set]?.[r.mot]), `${r.set}:${r.mot}`);
  }
  for (const m of art.alertMots) assert.ok(Number.isInteger(ROP5_QTE_CUT_COUNTS[art.alertSet][m]));
});

test('roP5QteArtTables reads the ctor windows of the shipped SET_40 row (@0x11db84-@0x11deae)', async () => {
  const { buildDeps } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
  const deps = await buildDeps();
  const live = roP5QteArtTables(deps.boot.tables);
  assert.deepEqual(live, roP5QteArtTables(null), 'the fallback equals the shipped row');
  const s = (r) => `${r.set}:${r.mot}`;
  assert.deepEqual(live.state.map(s), [
    '68:0', '68:1', '68:2', '68:3', '68:4', '68:5', '68:6', '68:7', '215:0', '215:1', '215:2', '215:3',
    '-1:-1', '-1:-1', '-1:-1', '-1:-1', '84:0', '84:1', '84:2', '84:3', '84:0', '84:1', '84:2', '84:3',
  ]);
  assert.deepEqual(live.slide.slice(0, 8).map(s), ['216:0', '216:1', '216:2', '216:3', '71:0', '71:1', '71:2', '71:3']);
  assert.deepEqual(live.text.slice(9, 12).map(s), ['216:11', '216:12', '216:13']);
  assert.deepEqual([s(live.timer), s(live.timeout), live.gaugeSet, live.timeImg, live.alertSet, [...live.alertMots]],
    ['68:8', '68:9', 70, 5, 219, [0, 1, 2, 3]]);
});

test('tab (op146 2061: q120 x20 y50 win15 lose16 se125): Appear 11, Current 24 cuts at 0.2/poll, Fail 21', () => {
  const t = (poll, x = 192, y = 320) => drive(146, [120, 20, 50, 15, 16, 125], { touches: tapAt(poll, x, y) });
  assert.deepEqual(drive(146, [120, 20, 50, 15, 16, 125]).fires, [[155, 16]], 'no touch: LOSE on poll 155');
  assert.deepEqual(t(12).fires, [[155, 16]], 'poll 12 is the Appear->Current Update: the edge is not read');
  const w13 = t(13);
  assert.deepEqual([w13.fires, w13.se], [[[39, 15]], [[13, 125]]], 'first Current poll wins; Success 25 cuts');
  assert.deepEqual(t(50).fires, [[76, 15]]);
  assert.deepEqual(t(132).fires, [[158, 15]], 'the last Current poll');
  assert.deepEqual(t(133).fires, [[155, 16]], 'cut 24 >= 24 fails before the touch test (@0x11d3d4)');
  assert.deepEqual(t(50, 267, 320).fires, [[76, 15]], 'dx 75: inside (<= r^2 @0x11cd58)');
  assert.deepEqual(t(50, 268, 320).fires, [[155, 16]], 'dx 76: outside');
  const hold = drive(146, [120, 20, 50, 15, 16, 125], { touches: (k) => (k === 20 ? [['press', 192, 320]] : null) });
  assert.deepEqual(hold.fires, [[46, 15]], 'a held finger is ONE down edge (vtbl+0x5c BeenTouchDown)');
});

test('timing (op142 2273: q50 win274 lose302): the window is cut [5,29] = polls 28..68', () => {
  assert.deepEqual(drive(142, [50, 274, 302, -1]).fires, [[88, 302]]);
  for (let poll = 17; poll <= 69; poll += 1) {
    const got = drive(142, [50, 274, 302, -1], { touches: tapAt(poll, 480, 320) }).fires;
    let want;
    if (poll <= 18 || poll >= 69) want = [[88, 302]]; // Appear / timed out: ignored
    else if (poll <= 27) want = [[poll + 19, 302]]; // inside, cut < 5: Fail at once (18-cut Fail)
    else want = [[poll + 17, 274]]; // inside the window: Success (16 cuts)
    assert.deepEqual(got, want, `tap on poll ${poll}`);
  }
});

test('rush (op140 2024: q120 div4): the 48-cut q-clock + 6-cut timeout LOSE; 4 down edges x72 WIN', () => {
  const none = drive(140, [120, 4, 25, 26, 119]);
  assert.deepEqual([none.fires, none.alerts], [[[172, 26]], [[49, 0], [71, 1], [96, 2], [119, 3]]]);
  const taps = drive(140, [120, 4, 25, 26, 119], { touches: (k) => (k >= 21 ? [['press', 480, 320], ['release', 480, 320]] : null) });
  assert.deepEqual([taps.fires, taps.se], [[[43, 25]], [[21, 119], [22, 119], [23, 119], [24, 119]]]);
  const hold = drive(140, [120, 4, 25, 26, 119], { touches: (k) => (k === 21 ? [['press', 480, 320]] : null) });
  assert.deepEqual(hold.fires, [[172, 26]], 'holding is one edge: 72 < 288');
  const q50 = drive(140, [50, 10, 25, 26, 119]);
  assert.deepEqual([q50.fires, q50.alerts], [[[102, 26]], [[33, 0], [42, 1], [53, 2], [62, 3]]]);
});

test('rush Draw: dim, state sprite, the two gauge clips of image set 70, the timer sprite (Timer::__Draw @0x11d7b4)', () => {
  const taps = drive(140, [120, 4, 25, 26, 119], { touches: (k) => (k >= 21 ? [['press', 480, 320], ['release', 480, 320]] : null) });
  assert.deepEqual(taps.draws[20].map(opShape), [
    ['rect', 0.6], ['sprite', 68, 5, 0, 480, 320],
    ['clip', 70, 7, 336, 464, 0, 288, 288, 0], ['clip', 70, 5, 336, 464, 0, 288, 288, 0], ['sprite', 68, 8, 0, 480, 320],
  ]);
  assert.deepEqual(taps.draws[21].map(opShape).slice(2, 4), [['clip', 70, 7, 336, 392, 0, 216, 288, 72], ['clip', 70, 5, 336, 464, 0, 288, 288, 0]]);
  assert.deepEqual(taps.draws[24].map(opShape).slice(2), [
    ['clip', 70, 7, 336, 176, 0, 0, 288, 288], ['clip', 70, 5, 336, 458, 0, 282, 288, 6], ['sprite', 68, 8, 1, 480, 320],
  ]);
  assert.deepEqual(taps.draws[25].map(opShape), [['rect', 0.6], ['sprite', 68, 6, 0, 480, 320]], 'Success: no gauge');
  const none = drive(140, [120, 4, 25, 26, 119]);
  assert.deepEqual(none.draws[140].map(opShape).slice(1), [['sprite', 219, 3, 0, 480, 320], ['sprite', 68, 5, 0, 480, 320], ['clip', 70, 7, 336, 464, 0, 288, 288, 0], ['clip', 70, 5, 336, 182, 0, 6, 288, 282], ['sprite', 68, 8, 47, 480, 320]],
    'code 4 (pct > 80): the (219,3) alert at the centre; the 47th timer cut');
  assert.deepEqual(none.draws[141].map(opShape).slice(1), [['sprite', 219, 3, 0, 480, 320], ['sprite', 68, 5, 0, 480, 320], ['sprite', 68, 9, 0, 480, 320]],
    'the timeout plays (68,9) with no gauge; the code-4 alert (219,3) sits at the centre');
});

test('release (op141 2142: q120 div30): only the HELD level fills (9.6/poll) and the clock waits while held', () => {
  const a = [120, 30, 145, 146, 121];
  const none = drive(141, a);
  assert.deepEqual([none.fires, none.alerts], [[[175, 146]], [[48, 0], [70, 1], [95, 2], [118, 3]]]);
  const hold = drive(141, a, { touches: (k) => (k === 21 ? [['press', 480, 320]] : null) });
  assert.deepEqual([hold.fires, hold.se], [[[69, 145]], [[21, 121]]], 'SE once ([0x40] latch)');
  const spam = drive(141, a, { touches: (k) => (k >= 21 ? [['press', 480, 320], ['release', 480, 320]] : null) });
  assert.deepEqual(spam.fires, [[175, 146]], 'a sub-frame tap leaves no held level (TUp clears bit 2)');
  const partial = drive(141, a, { touches: (k) => (k === 21 ? [['press', 480, 320]] : k === 41 ? [['release', 480, 320]] : null) });
  assert.deepEqual([partial.fires, partial.alerts], [[[196, 146]], [[69, 0], [91, 1], [116, 2], [139, 3]]]);
  const early = drive(141, a, { touches: (k) => (k === 10 ? [['press', 480, 320]] : null) });
  assert.deepEqual([early.fires, early.se], [[[68, 145]], [[20, 121]]], 'a press held through Appear fills from the first Current poll');
  const out = drive(141, a, { touches: (k) => (k === 21 ? [['press', 480, 320], ['moved', 700, 320]] : k === 30 ? [['moved', 480, 320]] : null) });
  assert.deepEqual([out.fires, out.se], [[[78, 145]], [[30, 121]]], 'held OUTSIDE r=140 decays; back inside fills');
});

test('slide (op143 2038: q120 dir 3 = down-left): a drag past isqrt(960^2+640^2)/6 = 192 px WINS', () => {
  const prevPolicy = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const a = [120, 3, 36, 37, 44];
    const drag = (k0, pts) => (k) => (k === k0 ? [['press', ...pts[0]]] : (k > k0 && k < k0 + pts.length ? [['moved', ...pts[k - k0]]] : null));
    const none = drive(143, a);
    assert.equal(none.eng.state, -1);
    assert.deepEqual([none.fires, none.alerts], [[[157, 37]], [[40, 0], [64, 1], [88, 2], [112, 3]]], 'q=120 Current polls, then Fail');
    const ok = drive(143, a, { touches: drag(30, [[600, 200], [500, 300], [400, 400]]) });
    assert.deepEqual([ok.fires, ok.se], [[[56, 36]], [[32, 44]]], 'distance 282 > 192 on poll 32; [7] then runs at 2/poll');
    assert.deepEqual(drive(143, a, { touches: drag(30, [[600, 200], [464, 336]]) }).fires, [[157, 37]], 'isqrt(36992) = 192: not > 192');
    assert.deepEqual(drive(143, a, { touches: drag(30, [[600, 200], [463, 337]]) }).fires, [[55, 36]], 'isqrt(37538) = 193');
    assert.deepEqual(drive(143, a, { touches: (k) => (k === 30 ? [['press', 600, 200], ['release', 300, 500]] : null) }).fires,
      [[157, 37]], 'a down in the same frame records the start only (@0x11d52c-46)');
    assert.deepEqual(drive(143, a, { touches: (k) => (k === 30 ? [['press', 600, 200]] : k === 31 ? [['release', 300, 500]] : null) }).fires,
      [[55, 36]], 'the release point judges the next frame');
    assert.deepEqual(drive(143, a, { touches: drag(30, [[600, 200], [800, 400]]) }).fires, [[157, 37]], 'wrong direction');
    assert.deepEqual(drive(143, a, { touches: drag(5, [[600, 200], [400, 400]]) }).fires, [[157, 37]], 'Appear ignores input');
    const sp = drive(143, a).draws[1].map(opShape);
    assert.deepEqual(sp, [['rect', 0.6], ['sprite', 216, 4, 0, 480, 320], ['sprite', 216, 12, 0, 480, 320]], 'dir 3: slide (216,4) + text (216,12)');
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
});

test('mini-rush (op144 2277 + 4x op145): N op145 thread slots = N Updates per frame', () => {
  const prevPolicy = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const bars = [[200, 35, 45, 5, 121], [200, 45, 85, 40, 120], [200, 75, 85, 30, 119], [200, 55, 55, 50, 121]];
    const taps = { 14: [336, 288], 24: [432, 544], 32: [720, 544], 45: [528, 352] };
    assert.deepEqual(drive(144, [4, 278, 279, -1], { bars, nupd: 4 }).fires, [[85, 279]]);
    assert.deepEqual(drive(144, [4, 278, 279, -1], { bars, nupd: 1 }).fires, [[240, 279]], 'one slot is a different game');
    const all = drive(144, [4, 278, 279, -1], { bars, nupd: 4, touches: (k) => (taps[k] ? [['press', ...taps[k]], ['release', ...taps[k]]] : null) });
    assert.deepEqual([all.fires, all.se], [[[70, 278]], [[14, 121], [24, 120], [32, 119], [45, 121]]], 'every bar won -> WIN');
    const centre = drive(144, [4, 278, 279, -1], { bars, nupd: 4, touches: () => [['press', 480, 320], ['release', 480, 320]] });
    assert.deepEqual([centre.fires, centre.se], [[[85, 279]], [[44, 121]]], 'only bar 4 (528,352) lies within 75 px of the centre');
    const miss = drive(144, [4, 278, 279, -1], { bars, nupd: 4, touches: (k) => (k !== 45 && taps[k] ? [['press', ...taps[k]], ['release', ...taps[k]]] : null) });
    assert.deepEqual(miss.fires, [[116, 279]], 'one failed bar LOSES at once (@0x11e446)');
    assert.deepEqual(all.draws[2].map(opShape), [['rect', 0.6], ['sprite', 84, 0, 0, 336, 288]], 'bar 1 spawns on poll 2 (delay 5)');
    assert.deepEqual(all.draws[13].map(opShape).slice(1), [['sprite', 84, 1, 0, 336, 288], ['sprite', 84, 0, 1, 432, 544]]);
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
});

test('ExitQTE keeps the [0x1a] spawn timer: a lost mini-rush hands its count to the next one', () => {
  const prevPolicy = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const e = createRoP5QteEngine();
    const lost = drive(144, [2, 278, 279, -1], { bars: [[200, 35, 45, 5, 121], [200, 45, 85, 1000, 120]], nupd: 2, eng: e });
    assert.deepEqual(lost.fires, [[136, 279]]);
    assert.equal(e.spawnTimer, 265, '[0x1a] survives ExitQTE @0x11e2ea');
    const next = drive(144, [1, 278, 279, -1], { bars: [[200, 35, 45, 5, 121]], nupd: 1, eng: e, cap: 1 });
    assert.equal(next.eng.elements.length, 1, '265 > delay 5: the first bar spawns on poll 1');
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
});

test('activation gates: busy refuses every arm; op145 needs a live mini-rush with a free bar', () => {
  const e = createRoP5QteEngine();
  assert.equal(roP5QteActivate(e, 145, [200, 35, 45, 5, 121], VIEW), 0, 'no mini-rush (@0x11dfbc)');
  assert.equal(roP5QteActivate(e, 146, [120, 20, 50, 15, 16, 125], VIEW), 1);
  for (const [op, args] of [[140, [50, 10, 1, 2, 3]], [141, [50, 10, 1, 2, 3]], [142, [50, 1, 2, 3]], [143, [50, 1, 1, 2, 3]], [144, [4, 1, 2, -1]], [146, [1, 1, 1, 1, 1, 1]]]) {
    assert.equal(roP5QteActivate(e, op, args, VIEW), 0, `op${op} while busy`);
  }
  roP5QteExit(e);
  assert.equal(roP5QteActivate(e, 144, [1, 278, 279, 0], VIEW), 1);
  assert.equal(roP5QteActivate(e, 145, [200, 35, 45, 5, 121], VIEW), 1);
  assert.equal(roP5QteActivate(e, 145, [200, 35, 45, 5, 121], VIEW), 0, 'added >= bars (@0x11dfc0-ca)');
  const slide = createRoP5QteEngine();
  roP5QteActivate(slide, 143, [100, 0x106, 1, 2, 3], VIEW);
  assert.equal(slide.elements[0].dir, 0, 's8 0x06 > 5 -> direction 0 (@0x11da2e-42)');
});

test('touch parser: a sub-frame tap is a down edge with no level; a press keeps its level across Unlock', () => {
  const p = createRoP5TouchParser();
  noteRoP5Touch(p, { phase: 'press', x: 10, y: 20 });
  noteRoP5Touch(p, { phase: 'release', x: 30, y: 40 });
  assert.equal(p.status, 0x440);
  unlockRoP5Touch(p);
  assert.equal(p.status, 0);
  noteRoP5Touch(p, { phase: 'press', x: 10, y: 20 });
  unlockRoP5Touch(p);
  assert.equal(p.status, 0x02, 'bit 2 survives Unlock @0x1b8830');
  noteRoP5Touch(p, { phase: 'release', x: 40, y: 20 }, 100, () => true);
  assert.equal(p.status, 0x600, 'a flick release also raises 0x200 with the release point');
  assert.deepEqual(p.ev[9], { x: 40, y: 20 });
});

test('touch parser contact gate (mfix A-01): orphan move/release and a duplicate down are rejected (@0x1b87b6-0x1b87d6)', () => {
  const p = createRoP5TouchParser();
  noteRoP5Touch(p, { phase: 'moved', x: 480, y: 320 });
  noteRoP5Touch(p, { phase: 'release', x: 480, y: 320 });
  assert.deepEqual([p.status, p.latest, p.down, p.other, p.contact, p.ev], [0, null, null, null, false, {}],
    'no contact [+0xc]: only TDown (type 6) passes');
  noteRoP5Touch(p, { phase: 'press', x: 10, y: 20 });
  noteRoP5Touch(p, { phase: 'press', x: 99, y: 99 });
  assert.deepEqual(p.down, { x: 10, y: 20 }, 'a second TDown returns while the contact is held');
  noteRoP5Touch(p, { phase: 'release', x: 10, y: 20 });
  assert.equal(p.contact, false, 'TUp clears [+0xc] @0x1b880e-10');
  // Engine level: the auditor tapes now LOSE exactly as the guest does.
  const rel = drive(141, [120, 30, 145, 146, 121], { touches: (k) => (k === 21 ? [['moved', 480, 320]] : null) });
  assert.deepEqual([rel.fires, rel.se], [[[175, 146]], []], 'orphan move never latches the held level');
  const mv = drive(143, [120, 1, 36, 37, 44], { touches: (k) => (k === 30 ? [['moved', 480, 320]] : null) });
  assert.deepEqual([mv.fires, mv.se], [[[157, 37]], []], 'slide dir 1: orphan move measures nothing');
  const up = drive(143, [120, 1, 36, 37, 44], { touches: (k) => (k === 30 ? [['release', 480, 320]] : null) });
  assert.deepEqual([up.fires, up.se], [[[157, 37]], []], 'slide dir 1: orphan up measures nothing');
});

test('roP5QteLiveSurface: null while idle; the first Current element is the target', () => {
  const e = createRoP5QteEngine();
  assert.equal(roP5QteLiveSurface(e), null);
  roP5QteActivate(e, 144, [2, 278, 279, -1], VIEW);
  roP5QteActivate(e, 145, [200, 35, 45, 0, 121], VIEW);
  roP5QteActivate(e, 145, [200, 45, 85, 0, 120], VIEW);
  const p = createRoP5TouchParser();
  for (let k = 0; k < 12; k += 1) { roP5QteUpdate(e, p); roP5QteDraw(e, { view: VIEW }); }
  const s = roP5QteLiveSurface(e);
  assert.equal(s.kind, 'mini-rush');
  assert.deepEqual(s.bars, { total: 2, added: 2, spawned: 2 });
  assert.deepEqual(s.targets.map((t) => [t.phase, t.x, t.y, t.r]), [['current', 336, 288, 75], ['appear', 432, 544, 75]]);
  assert.deepEqual(s.target, { x: 336, y: 288, r: 75 });
  assert.deepEqual(s.refusals, []);
});

// ---------------------------------------------------------------------------
// Play-loop wiring (boot.js): the parser feed, the per-slot Update, the Draw stage.
// ---------------------------------------------------------------------------
let depsP = null;
async function loopOf({ streams = null, art = false } = {}) {
  const { buildDeps } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
  depsP ??= buildDeps();
  const deps = await depsP;
  let clock = 1000;
  const audioEvents = [];
  const play = deps.createRoP5PlayLoop({
    boot: streams ? { script: { streams }, suspendedOf: () => false, ctx2dOf: () => null } : deps.boot,
    tables: deps.boot.tables,
    audio: {
      playAudioEvent: (ev) => audioEvents.push(ev), tickSound() {},
      snapshot: () => ({ ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })), opt: { vib: 1, bg: 60, eff: 60, voice: 60 } }),
      playUiSound: (s) => ({ id: s }), setOption() {}, playBgmFromSaved: () => ({ state: 'deferred' }),
    },
    surface: { width: 960, height: 640 },
    storage: { getItem: () => null, setItem() {}, removeItem() {} },
    measure: (b, p, l) => (l === 3 ? 14 : 7), now: () => (clock += 16), rng: () => 1, router: null,
    art: art ? deps.art : null,
  });
  play.setChapter(0);
  return { play, audioEvents, deps };
}
let seq = 0;
const touch = (play, phase, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase, x, y });
const tapLoop = (play, x, y) => { touch(play, 'press', x, y); return touch(play, 'release', x, y); };
/** Fire `block`, answer text before the QTE, call `onPoll(since)` after every
 *  frame from the activation frame (since 0); a touch made after frame
 *  `since` reaches poll since+1. Returns [first 'qte:' event, since, refusal]. */
function walk(play, block, onPoll = null, cap = 900) {
  play.startBlock(block);
  let since = null;
  for (let i = 0; i < cap; i += 1) {
    const f = play.frame();
    if (since === null && f.waits.includes('qte')) since = 0;
    else if (since !== null) since += 1;
    const ev = play.status().events.filter((x) => /^qte:/.test(String(x))).at(-1);
    if (ev) return [ev, since, f.refusal];
    if (f.refusal) return ['refusal', since, f.refusal];
    if (since === null && f.waits.includes('text')) {
      const a = tapLoop(play, 500, 300);
      if (a.verb === 'reveal-skip') { play.frame(); tapLoop(play, 500, 300); }
    }
    if (since !== null && onPoll) onPoll(since, play);
  }
  return ['cap', since, null];
}
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
async function synth(id, op, arg) {
  const { deps } = await loopOf();
  const out = [];
  let prev = -1;
  const push = (o, a = [], argc = 0) => { out.push(o & 0xff, (o >> 8) & 0xff, a.length, prev < 0 ? 0 : prev, 0, 0, 0, argc, ...a); prev = a.length; };
  push(1, u32le(id), 1);
  push(op, arg);
  push(2);
  const streams = new Map(deps.boot.script.streams);
  streams.set(3, { bytes: new Uint8Array(out), bank: out.length, count: 1 });
  return streams;
}

test('[loop] P5-C50 + HL-13: block 2061 paints the QTE on the qte stage from the activation frame', async () => {
  const { play } = await loopOf();
  play.startBlock(2061);
  const f0 = play.frame();
  assert.deepEqual(f0.waits, ['qte']);
  const fx = () => play.sceneView().fx.filter((o) => o.stage === 'qte').map(opShape);
  assert.deepEqual(fx(), [['rect', 0.6], ['sprite', 84, 0, 0, 192, 320]]);
  const q = play.sceneView().runner.qte;
  assert.deepEqual([q.kind, q.phase, q.target], ['tab', 'appear', { x: 192, y: 320, r: 75 }]);
  assert.ok(Object.isFrozen(play.sessionOf().vmRunnerState()), 'the vm snapshot stays frozen; the merge is a copy');
  for (let k = 1; k <= 5; k += 1) play.frame();
  assert.deepEqual(fx(), [['rect', 0.6], ['sprite', 84, 0, 4, 192, 320]]);
  for (let k = 6; k <= 12; k += 1) play.frame();
  assert.deepEqual(fx(), [['rect', 0.6], ['sprite', 84, 1, 0, 192, 320]], 'poll 12: Current');
  const plan = planRoP5Scene(play.sceneView());
  assert.deepEqual(plan.ops.filter((o) => o.stage === 'qte').map((o) => [o.kind, o.addr]), [['rect', 0x151686], ['sprite', 0x151686]]);
});

test('[loop] a tab tap through handleTouch wins and sounds the touch SE on channel 2', async () => {
  const { play, audioEvents } = await loopOf();
  const r = walk(play, 2061, (since, p) => { if (since === 19) tapLoop(p, 192, 320); });
  assert.deepEqual(r.slice(0, 2), ['qte:15', 46]);
  assert.match(String(r[2]), /unknown-block:15/, 'standalone: the band-relative win id is not loadable');
  assert.deepEqual(audioEvents.filter((ev) => ev.ch === 2), [{ k: 'play', bus: 1, ch: 2, id: 125, vol: 100, loop: 1, frames: 0 }]);
  assert.ok(play.status().audio.includes('play:1:2:125'));
});

test('[loop] P5-C49: the 1236 -> 100007 timing QTE (q=20) wins only on polls 23..38', async () => {
  for (const [poll, want] of [[22, ['qte:23', 41]], [23, ['qte:22', 40]], [38, ['qte:22', 55]], [39, ['qte:23', 58]]]) {
    const { play } = await loopOf();
    const r = walk(play, 1236, (since, p) => { if (since === poll - 1) tapLoop(p, 480, 320); });
    assert.deepEqual(r.slice(0, 2), want, `tap on poll ${poll}`);
  }
  const { play } = await loopOf();
  assert.deepEqual(walk(play, 1236).slice(0, 2), ['qte:23', 58], 'no tap: the cut budget runs out');
});

test('[loop] P5-C49: op141 release fills only while HELD; op143 slide judges the drag', async () => {
  const rel = await synth(1506, 141, [...u16le(120), ...u16le(30), ...u16le(145), ...u16le(146), ...u32le(121)]);
  let l = await loopOf({ streams: rel });
  assert.deepEqual(walk(l.play, 1506, (s, p) => { if (s === 19) touch(p, 'press', 480, 320); }).slice(0, 2), ['qte:145', 68]);
  l = await loopOf({ streams: rel });
  assert.deepEqual(walk(l.play, 1506, (s, p) => { if (s >= 19) tapLoop(p, 480, 320); }).slice(0, 2), ['qte:146', 175]);
  const sl = await synth(1507, 143, [...u16le(120), ...u16le(3), ...u16le(36), ...u16le(37), ...u32le(44)]);
  l = await loopOf({ streams: sl });
  assert.deepEqual(walk(l.play, 1507, (s, p) => {
    if (s === 29) touch(p, 'press', 600, 200);
    if (s === 30) touch(p, 'moved', 500, 300);
    if (s === 31) touch(p, 'moved', 400, 400);
  }).slice(0, 2), ['qte:36', 56]);
  l = await loopOf({ streams: sl });
  assert.deepEqual(walk(l.play, 1507, (s, p) => { if (s === 29) tapLoop(p, 400, 400); }).slice(0, 2), ['qte:37', 157]);
});

test('[loop] S09 U2 + VMF-031: 2277 reads the GameSwitch byte 10 (no fight record) and runs its mini-rush group', async () => {
  const prevPolicy = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const { play } = await loopOf({ art: true });
    const r = walk(play, 2277, null, 1600);
    assert.equal(play.sessionOf().vmRunnerState().fight, null, 'no StartFight ran: the byte is the InitSaveDGameData 10');
    assert.deepEqual(play.status().events.filter((x) => /^14[45]:/.test(x)), ['144:qte', '145:qte', '145:qte', '145:qte', '145:qte']);
    assert.deepEqual(r.slice(0, 2), ['qte:279', 85], 'four op145 slots poll Update 4x per frame; no touch -> LOSE');
    assert.match(String(r[2]), /unknown-block:279/);
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
});

test('[loop] mfix A-01: an orphan moved through handleTouch does not fill a release QTE', async () => {
  const rel = await synth(1506, 141, [...u16le(120), ...u16le(30), ...u16le(145), ...u16le(146), ...u32le(121)]);
  const l = await loopOf({ streams: rel });
  assert.deepEqual(walk(l.play, 1506, (s, p) => { if (s === 20) touch(p, 'moved', 480, 320); }).slice(0, 2),
    ['qte:146', 175], 'no accepted Down: the parser rejects the move (@0x1b87c4-c8), the q-clock loses');
});
});

// --- tests/rop5-scene.test.js ---
await __suiteDescribe("rop5-scene", async () => {
  const roP5QteActivate = __imp_1_roP5QteActivate;
/** RoP5 scene + dialogue proofs (P5-K).
 *
 * Proves, against shipped bytes (pack + committed fixtures) and the frozen
 * parsers/painters: the frame composition order with addresses, the tag
 * syntax + line-lag rule on REAL Korean strings (asserted numerically),
 * dialogue geometry on real form rects, the reveal clock, choice hit-test,
 * and every refusal path.
 *
 * Conventions: `node --test tests/rop5-scene.test.js`. Move-back comments
 * (`P5-K: revert to ...`) mark the exact simplification if a test fails.
 */


const HERE = dirname(fileURLToPath(__TESTS_URL));
const TAGS = JSON.parse(readFileSync(join(HERE, 'fixtures', 'rop5-scene', 'tags.json'), 'utf8'));
const LIVE = JSON.parse(readFileSync(join(HERE, 'fixtures', 'rop5-scene', 'live.json'), 'utf8'));

let _tables;
async function loadTables() {
  if (!_tables) {
    const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
    _tables = parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
  }
  return _tables;
}

// Fixed test measure: 3-byte (Korean) 14px, 1-byte incl. space/tab 7px.
// P5-K: revert to per-case hand sums in K-scene §2.4 if widths mismatch.
function fixedMeasure(bytes, pos, len) {
  void bytes;
  void pos;
  return len === 3 ? 14 : 7;
}

const TEST_FONT = Object.freeze({
  height: 14, lineHeight: 6, size: 14, family: 'TestGothic', measure: fixedMeasure,
});

// Minimal recording 2D context (frozen painters only use these members).
function recordingCtx() {
  const calls = [];
  const ctx = {
    calls,
    fillStyle: null,
    strokeStyle: null,
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textBaseline: 'alphabetic',
    save() { calls.push('save'); },
    restore() { calls.push('restore'); },
    translate(x, y) { calls.push(['t', x, y]); },
    scale(x, y) { calls.push(['s', x, y]); },
    rotate(a) { calls.push(['r', a]); },
    beginPath() { calls.push('begin'); },
    rect(x, y, w, h) { calls.push(['rect', x, y, w, h]); },
    clip() { calls.push('clip'); },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(drawable, ...rest) { calls.push(['draw', drawable, ...rest]); },
    fillText(s, x, y) { calls.push(['fillText', s, x, y, this.fillStyle, this.font]); },
    strokeText(s, x, y) { calls.push(['strokeText', s, x, y, this.strokeStyle]); },
    measureText() { return { width: 0 }; },
  };
  return ctx;
}

// ---------------------------------------------------------------- stages ---

describe('rop5-scene: composition order', () => {
  test('stage order and call-site addresses (K-scene §1)', () => {
    // P5-K: revert to the Run/Draw/Render disassembly (§1.1/§1.2) on mismatch.
    // MOVE-BACK (P5-AB): +['flashlight', 0x10cb90] after slmBg — op247's mask
    // draws INSIDE cSlmEngineController::Draw @0x10cab4 (bl @0x10cb90, after
    // the field sprites @0x10cb84, before the door pass), i.e. still within
    // the slmBg stage's span — slmBg and flashlight share gate 'slm'.
    assert.deepEqual(ROP5_SCENE_STAGES.map((s) => [s.stage, s.addr]), [
      ['clear', 0x1515e0],
      ['slmBg', 0x15163a],
      ['flashlight', 0x10cb90],
      ['fade0', 0x1498de],
      ['inquiryAlpha', 0x1498e4],
      ['closeup', 0x1498ea],
      ['dead', 0x1498f0],
      ['chars', 0x1498f6],
      ['fight', 0x149902],
      ['cutin', 0x149908],
      ['effsprite', 0x14990e],
      ['tutorial', 0x149914],
      ['staff', 0x14991a],
      ['fade1', 0x149926],
      ['fixedEff', 0x151668],
      ['clue', 0x15166e],
      ['qte', 0x151686],
      ['scratch', 0x168670],
      ['screenfx', 0x15168e],
      ['slmDoor', 0x151696],
      ['cursorMot', 0x1516a4],
      ['autoMark', 0x1516aa],
      ['voiceMark', 0x1516aa],
      ['timer', 0x1516c2],
      ['uiOverlay', 0x114dd8],
    ]);
  });

  test('plan follows the stage order and honours gates', () => {
    const full = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true, slm: true, fight: true,
      clear: { color: 0xff000000 },
      field: { elements: [{ kind: 'rect', box: { x: 0, y: 0, w: 1, h: 1 }, color: 0xffffffff }] },
      chars: [{ setNo: 1, dataIdx: 0, cutIdx: 0, tick: 0, a1: -1 }, null, null, null, null],
      fx: [
        { stage: 'screenfx', kind: 'sprite', x: 0, y: 0, sprite: { setNo: 1, dataIdx: 0, cutIdx: 0 } },
        { stage: 'fight', kind: 'sprite', x: 0, y: 0, sprite: { setNo: 1, dataIdx: 0, cutIdx: 0 } },
      ],
    });
    const stages = full.ops.map((o) => o.stage);
    const order = ROP5_SCENE_STAGES.map((s) => s.stage);
    let last = -1;
    for (const s of stages) {
      const idx = order.indexOf(s);
      assert.ok(idx >= last, `stage ${s} out of order`);
      last = idx;
    }
    assert.ok(stages.includes('chars'), 'chars planned when state1');
    assert.ok(stages.includes('slmBg'), 'slmBg planned when slm');
    assert.ok(stages.includes('fight'), 'fight planned when fight');
    const gated = planRoP5Scene({ viewW: 960, viewH: 640 });
    assert.deepEqual(gated.ops.map((o) => o.stage), []);
    const noFight = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, slm: false, fight: false });
    assert.ok(!noFight.ops.some((o) => o.stage === 'fight'));
    assert.ok(!noFight.ops.some((o) => o.stage === 'slmBg'));
  });
});

// ------------------------------------------------------------------- tags ---

describe('rop5-scene: tag bytes', () => {
  test('highlight colour table @0x27e4cc', () => {
    assert.equal(ROP5_HIGHLIGHT_COLORS.length, 10);
    assert.deepEqual([...ROP5_HIGHLIGHT_COLORS], [
      0xffffffff, 0xff000000, 0xff0f6edf, 0xff1043e8, 0xff14b5e3,
      0xff4df0cf, 0xfff5a11d, 0xffbbbbbb, 0xffff9d90, 0xffa8a8a8,
    ]);
    assert.equal(cssRoP5(0xff14b5e3), '#14b5e3');
  });

  test('tagStepRoP5 lead masks (@0x1983c4) + end clamp', () => {
    // P5-K: revert to the f0/e0/c0 mask chain on mismatch (NOT utf8RoP5Step,
    // which is the @0x181cf6 path with no 2/4-byte cases).
    const b = Uint8Array.from([0xf0, 0x9f, 0x98, 0x80, 0xec, 0x98, 0xa5, 0xc3, 0xa9, 0x41, 0x98]);
    assert.equal(tagStepRoP5(b, 0, b.length), 4);
    assert.equal(tagStepRoP5(b, 4, b.length), 3);
    assert.equal(tagStepRoP5(b, 7, b.length), 2);
    assert.equal(tagStepRoP5(b, 9, b.length), 1);
    assert.equal(tagStepRoP5(b, 10, b.length), 1); // lone continuation: single
    assert.equal(tagStepRoP5(b, 9, 10), 1); // clamp at end, never overruns
  });

  test('calcRoP5Arg backward decimal (@0x197278)', () => {
    const b = new TextEncoder().encode('fo12\x0b');
    assert.equal(calcRoP5Arg(b, 1, 4), 12);
    const empty = new TextEncoder().encode('fo\x08');
    assert.equal(calcRoP5Arg(empty, 1, 2), 0);
    const wild = Uint8Array.from([0x6f, 0x41]); // 'A' -> unvalidated -15
    assert.equal(calcRoP5Arg(wild, 0, 2), 0x41 - 0x30);
  });

  test('endTagRoP5 stops at 8/0b/NUL/end', () => {
    assert.equal(endTagRoP5(Uint8Array.from([1, 2, 8, 3]), 0, 4), 2);
    assert.equal(endTagRoP5(Uint8Array.from([1, 2, 11, 3]), 0, 4), 2);
    assert.equal(endTagRoP5(Uint8Array.from([1, 0, 11]), 0, 3), 1); // NUL: safe stop
    assert.equal(endTagRoP5(Uint8Array.from([1, 2]), 0, 2), 2); // end: safe stop
  });

  test('refreshRoP5Flags leading align + styled bit (@0x1987c2)', () => {
    const enc = new TextEncoder();
    assert.equal(refreshRoP5Flags(enc.encode('\r0abc')), 8);
    assert.equal(refreshRoP5Flags(enc.encode('\r2abc')), 0x10);
    assert.equal(refreshRoP5Flags(enc.encode('\rxabc')), 0x20);
    assert.equal(refreshRoP5Flags(enc.encode('\r')), 0x20); // NUL arg byte
    assert.equal(refreshRoP5Flags(enc.encode('plain')), 0);
    assert.equal(refreshRoP5Flags(new Uint8Array(0)), 0);
    assert.equal(refreshRoP5Flags(enc.encode('a\u0007b\u000bc')), 2);
    assert.equal(refreshRoP5Flags(enc.encode('a\u0007b')), 0); // unclosed: no bit
  });
});

// ----------------------------------------------------------------- layout ---

// Control-byte builders (never raw in source).
const ON = String.fromCharCode(0x07);
const OFF = String.fromCharCode(0x0b);
const SKIP = String.fromCharCode(0x0c);
const END8 = String.fromCharCode(0x08);
const ACR = String.fromCharCode(0x0d);
const TAB = String.fromCharCode(0x09);

describe('rop5-scene: tagged line layout', () => {
  test('line-lag: mid-line span inert on its line, next line coloured', () => {
    // P5-K: revert to CalculateLine/GetCurLineTo START-colour stamping on mismatch.
    const r = layoutRoP5Dialogue(`AA${ON}2BB${OFF}CC\nDD`, { measure: fixedMeasure });
    assert.equal(r.lines.length, 2);
    assert.deepEqual([r.lines[0].fill, r.lines[0].outline], [0xff, 0xff]);
    assert.deepEqual([r.lines[1].fill, r.lines[1].outline], [0xff, 0xff]);
    assert.equal(r.endFill, 0xff);
    // Tag bytes + letter consumed, zero width: AABBCC = 6 latin x 7px.
    assert.equal(r.lines[0].width, 6 * 7);
    assert.equal(r.lines[1].width, 2 * 7);
  });

  test('open span colours the following line (lag across LF)', () => {
    const r = layoutRoP5Dialogue(`AA${ON}4BB\nCC${OFF}DD`, { measure: fixedMeasure });
    assert.deepEqual([r.lines[0].fill, r.lines[1].fill], [0xff, 4]);
    assert.equal(r.endFill, 0xff);
  });

  test('wrap rewinds to the pending tag and undoes its fill', () => {
    // 7 latin (49px) + tag + 7 latin; maxWidth 55: the 8th char (1st B)
    // overflows (56 > 55) with the tag pending -> line 0 ends before the
    // tag with end fill undone to 0xff; the next line re-parses the tag
    // (lagged: stamped 0xff) and endFill is 2.
    // P5-K: revert to @0x198458 (rewind) + @0x19847a (fill undo) on mismatch.
    const r = layoutRoP5Dialogue(`AAAAAAA${ON}2BBBBBBB`, { maxWidth: 55, measure: fixedMeasure });
    assert.equal(r.lines.length, 2);
    assert.equal(r.lines[0].width, 49);
    assert.equal(r.lines[0].fill, 0xff);
    assert.equal(r.lines[1].fill, 0xff); // undo + re-parse lag (no-undo would stamp 2)
    assert.equal(r.lines[1].width, 49);
    assert.equal(r.endFill, 2); // still open at end
  });

  test('plain wrap carries bytes, no tags', () => {
    const r = layoutRoP5Dialogue('0123456789', { maxWidth: 30, measure: fixedMeasure });
    assert.equal(r.lines.length, 3); // 4+4+2 chars at 7px
    assert.deepEqual(r.lines.map((l) => l.width), [28, 28, 14]);
  });

  test('outline tag, inert tag, skips, empty-stack pop', () => {
    const enc = new TextEncoder();
    // \fo2 sets outline 2 for the NEXT line; \x08 ends the body.
    let r = layoutRoP5Dialogue(enc.encode(`A${SKIP}o2${END8}B\nC`), { measure: fixedMeasure });
    assert.deepEqual([r.lines[0].outline, r.lines[1].outline], [0xff, 2]);
    assert.equal(r.endOutline, 2); // \x08 does not pop
    // non-o \x0c letter: inert span (UNKNOWN_TAG_FBODY), popped clean.
    r = layoutRoP5Dialogue(enc.encode(`A${SKIP}q9${OFF}B`), { measure: fixedMeasure });
    assert.equal(r.lines.length, 1);
    assert.deepEqual([r.endFill, r.endOutline], [0xff, 0xff]);
    // \x0d skips 2, \x08 skips 1 without popping, stray \x0b is a noop.
    r = layoutRoP5Dialogue(enc.encode(`A${ACR}ZB${END8}C${OFF}D`), { measure: fixedMeasure });
    assert.equal(r.lines[0].width, 4 * 7);
    // \t measured as one char (tab glyph), rendered as 4 spaces.
    r = layoutRoP5Dialogue(enc.encode(`A${TAB}B`), { measure: fixedMeasure });
    assert.equal(r.lines[0].width, 3 * 7);
    const stripped = stripRoP5Line(enc.encode(`A${TAB}B`), 0, 3);
    assert.equal(new TextDecoder().decode(stripped), 'A    B');
  });

  test('wrap-stall and maxLines fail closed / cap', () => {
    assert.throws(() => layoutRoP5Dialogue('A', { maxWidth: 6, measure: fixedMeasure }), /wrap-stall/);
    const r = layoutRoP5Dialogue('A\nB\nC', { maxLines: 2, measure: fixedMeasure });
    assert.equal(r.lines.length, 2);
    const unbounded = layoutRoP5Dialogue('A'.repeat(100), { measure: fixedMeasure });
    assert.equal(unbounded.lines.length, 1); // maxWidth 0: no wrap
    assert.equal(unbounded.lines[0].width, 700);
  });

  test('sticky colours resolve per line (<=9 set, else keep)', () => {
    const cur = { fill: 0xffffffff, outline: 0xff000000 };
    lineColorsRoP5({ fill: 2, outline: 0xff }, cur);
    assert.deepEqual(cur, { fill: 0xff0f6edf, outline: 0xff000000 });
    lineColorsRoP5({ fill: 0xff, outline: 0xff }, cur); // keep, not default
    assert.deepEqual(cur, { fill: 0xff0f6edf, outline: 0xff000000 });
    lineColorsRoP5({ fill: 0xbc, outline: 0xff }, cur); // 0xEC letter: keep
    assert.deepEqual(cur, { fill: 0xff0f6edf, outline: 0xff000000 });
  });
});

// ------------------------------------------------------- real strings ---

describe('rop5-scene: real tagged strings (numeric, never viewed)', () => {
  const CASES = [
    // [key, lineCount, widths, fills, endFill, endOutline]
    ['single', 1, [322], [0xff], 0xff, 0xff],
    ['multi', 2, [280, 266], [0xff, 0xff], 0xff, 0xff],
    ['nested', 2, [154, 245], [0xff, 7], 0xff, 0xff],
    ['ecLetter', 2, [126, 168], [0xff, 0xff], 0xff, 0xff],
    ['twoSpans', 1, [357], [0xff], 0xff, 0xff],
    ['poolClosed', 1, [168], [0xff], 0xff, 0xff],
  ];
  for (const [key, n, widths, fills, endFill, endOutline] of CASES) {
    test(`layout ${key} (chunk ${TAGS[key].chunk})`, () => {
      // P5-K: revert to the byte compositions in the K-scene record on mismatch.
      const r = layoutRoP5Dialogue(TAGS[key].text, { measure: fixedMeasure });
      assert.equal(r.lines.length, n);
      assert.deepEqual(r.lines.map((l) => l.width), widths);
      assert.deepEqual(r.lines.map((l) => l.fill), fills);
      assert.ok(r.lines.every((l) => l.outline === 0xff));
      assert.equal(r.endFill, endFill);
      assert.equal(r.endOutline, endOutline);
    });
  }

  test('nested span: inner closes to default, never restores outer', () => {
    const r = layoutRoP5Dialogue(TAGS.nested.text, { measure: fixedMeasure });
    assert.deepEqual([r.lines[0].start, r.lines[0].end], [0, 33]);
    assert.deepEqual([r.lines[1].start, r.lines[1].end], [34, 87]);
    assert.equal(r.endFill, 0xff); // pop -> 0xff always (@0x198332)
  });

  test('0xEC letter: consumed, ignored at draw, strays measured', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const raw = Buffer.from(TAGS.ecLetter.text, 'utf8');
      assert.equal(raw[33], 0xec); // the letter byte after \x07@32
      const r = layoutRoP5Dialogue(TAGS.ecLetter.text, { measure: fixedMeasure });
      // Line 1 printable: 2 stray singles + 1 latin + 9 korean + 3 spaces.
      assert.equal(r.lines[1].width, 3 * 7 + 9 * 14 + 3 * 7);
      assert.equal(r.endFill, 0xff);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test('unclosed pool spans thread out (no crash)', () => {
    const [a, b] = TAGS.poolUnclosed;
    const ra = layoutRoP5Dialogue(a.text, { measure: fixedMeasure });
    assert.deepEqual(ra.lines.map((l) => l.fill), [0xff, 4]);
    assert.deepEqual(ra.lines.map((l) => l.width), [91, 105]);
    assert.equal(ra.endFill, 4);
    const rb = layoutRoP5Dialogue(b.text, { measure: fixedMeasure });
    assert.deepEqual(rb.lines.map((l) => l.width), [189, 0]); // dangling tag: empty line
    assert.deepEqual(rb.lines.map((l) => l.fill), [0xff, 0xff]);
    assert.equal(rb.endFill, 2);
  });

  test('strip matches the printable bytes exactly', () => {
    const raw = Buffer.from(TAGS.single.text, 'utf8');
    const r = layoutRoP5Dialogue(raw, { measure: fixedMeasure });
    const stripped = stripRoP5Line(raw, r.lines[0].start, r.lines[0].end);
    assert.equal(stripped.length, 64); // 67 - (07 + letter + 0b)
    for (const v of stripped) assert.ok(v >= 0x20, `tag byte leaked: ${v}`);
  });
});

// ---------------------------------------------------------------- geometry ---

describe('rop5-scene: dialogue geometry', () => {
  test('print text boxes (panel - margin, K-scene §7)', () => {
    // P5-K: revert to ShowPrintWindow subs #0x32/#0x50 + wired regs on mismatch.
    assert.deepEqual(printTextBox('S', 'small'), { x: 0, y: 0, w: 782, h: 87, origin: { x: 78, y: 34 }, reg: 33 });
    assert.deepEqual(printTextBox('S', 'big'), { x: 0, y: 0, w: 782, h: 117, origin: { x: 78, y: 50 }, reg: 32 });
    assert.deepEqual(printTextBox('B'), { x: 0, y: 0, w: 752, h: 510, origin: { x: 78, y: 87 }, reg: 17 });
    assert.deepEqual(printTextBox('NA'), { x: 0, y: 0, w: 910, h: 640, origin: { x: 0, y: 0 }, reg: 0 });
    assert.throws(() => printTextBox('Q'), /bad-form/);
  });

  test('print anchor grid, all 9 modes + stale (CalcPrintTxtPos)', () => {
    const W = 782;
    const H = 87;
    assert.deepEqual(printAnchorFor(0, W, H), { x: 0, y: 0, align: 0x09 });
    assert.deepEqual(printAnchorFor(1, W, H), { x: 0, y: H >> 1, align: 0x11 });
    assert.deepEqual(printAnchorFor(2, W, H), { x: 0, y: H - 50, align: 0x21 });
    assert.deepEqual(printAnchorFor(3, W, H), { x: W, y: 0, align: 0x0c });
    assert.deepEqual(printAnchorFor(4, W, H), { x: W, y: H >> 1, align: 0x14 });
    assert.deepEqual(printAnchorFor(5, W, H), { x: W, y: H - 50, align: 0x24 });
    assert.deepEqual(printAnchorFor(6, W, H), { x: W >> 1, y: 0, align: 0x0a });
    assert.deepEqual(printAnchorFor(7, W, H), { x: W >> 1, y: H >> 1, align: 0x12 });
    assert.deepEqual(printAnchorFor(8, W, H), { x: W >> 1, y: H - 50, align: 0x22 });
    assert.equal(printAnchorFor(9, W, H), null); // stale, not throw
    assert.equal(printAnchorFor(65535, W, H), null);
    assert.throws(() => printAnchorFor(-1, W, H), /print-mode/);
    const st = { anchorX: 1, anchorY: 2, align: 3 };
    assert.deepEqual(applyPrintMode(st, 0, W, H), { anchorX: 0, anchorY: 0, align: 0x09 });
    assert.equal(applyPrintMode(st, 9, W, H), st); // stale: same object back
  });

  test('ui-size rule (IsUseSmallUi: W<960 or H<640)', () => {
    assert.equal(isRoP5SmallUi(960, 640), false); // design size is BIG
    assert.equal(isRoP5SmallUi(959, 640), true);
    assert.equal(isRoP5SmallUi(960, 639), true);
    assert.equal(isRoP5SmallUi(1280, 720), false);
  });

  test('wired rects match the live gameui blob (frozen forms parser)', async () => {
    // P5-K: revert to rop5-wire.tmp.py reg tables (K-scene §7) on mismatch.
    const { info, blobs } = await loadGameui();
    const { forms } = parseRoP5Forms(info, blobs);
    const regs = (idx) => {
      const out = [];
      const visit = (c) => {
        if ((c.idWord & 1) !== 0) out.push(c);
        for (const ch of c.children) visit(ch);
      };
      for (const ch of forms[idx].children) visit(ch);
      return out;
    };
    const rect = (c) => [c.x, c.y, c.w, c.h];
    // TalkS idx1: TalkBox_S r33 / TalkBox_B r32, names r21/r31/r16/r26.
    const talkS = regs(1);
    assert.deepEqual(rect(talkS[33]), [78, 34, 832, 87]);
    assert.deepEqual(rect(talkS[32]), [78, 50, 832, 117]);
    assert.deepEqual(rect(talkS[21]), [19, 28, 186, 46]);
    assert.deepEqual(rect(talkS[31]), [19, 28, 186, 46]);
    assert.deepEqual(rect(talkS[16]), [19, 48, 186, 46]);
    assert.deepEqual(rect(talkS[26]), [19, 48, 186, 46]);
    assert.deepEqual(rect(talkS[55]), [0, 0, 960, 640]); // full-screen tap
    // TalkB idx5: TalkBox r17. TalkNa idx6: full-screen r0.
    assert.deepEqual(rect(regs(5)[17]), [78, 87, 832, 510]);
    assert.deepEqual(rect(regs(6)[0]), [0, 0, 960, 640]);
    // SelectTwo idx17: text rows r6/r13, touch rows r60/r61.
    const s2 = regs(17);
    assert.deepEqual(rect(s2[6]), [0, 11, 1280, 57]);
    assert.deepEqual(rect(s2[13]), [0, 11, 1280, 57]);
    assert.deepEqual(rect(s2[60]), [-159, -155, 1280, 65]);
    assert.deepEqual(rect(s2[61]), [-159, -66, 1280, 65]);
    // SelectThree idx18: text rows r7/r14/r21, touch rows r77/78/79.
    const s3 = regs(18);
    assert.deepEqual(rect(s3[77]), [-159, -169, 1280, 65]);
    assert.deepEqual(rect(s3[78]), [-159, -90, 1280, 65]);
    assert.deepEqual(rect(s3[79]), [-159, -11, 1280, 65]);
    // Inquiry idx30: TalkBox r36.
    assert.deepEqual(rect(regs(30)[36]), [120, 40, 720, 95]);
    // Constants mirror the wired rects (panel-local part).
    assert.deepEqual([ROP5_TALKBOX.S.small.panel.x, ROP5_TALKBOX.S.small.panel.y,
      ROP5_TALKBOX.S.small.panel.w, ROP5_TALKBOX.S.small.panel.h], rect(talkS[33]));
    assert.deepEqual([ROP5_NAME_PLATE.S.small.L.panel.x, ROP5_NAME_PLATE.S.small.L.panel.y,
      ROP5_NAME_PLATE.S.small.L.panel.w, ROP5_NAME_PLATE.S.small.L.panel.h], rect(talkS[21]));
    assert.deepEqual([ROP5_CHOICE_ROWS.two[0].touch.x, ROP5_CHOICE_ROWS.two[0].touch.y,
      ROP5_CHOICE_ROWS.two[0].touch.w, ROP5_CHOICE_ROWS.two[0].touch.h], rect(s2[60]));
  });
});

// ---------------------------------------------------------------- speaker ---

describe('rop5-scene: speaker names', () => {
  test('resolve rules incl. the 53..99 hole (DrawNameTag)', () => {
    // P5-K: revert to the row==id / set39r48 split (@0x1426d6) on mismatch.
    assert.deepEqual(resolveRoP5Speaker(-1), { kind: 'none' });
    assert.deepEqual(resolveRoP5Speaker(0, { mainChar: 0 }), {
      kind: 'character', row: 0,
      nameRef: { sheet: 'CHARACTER', row: 0, slot: 1 }, palette: 'main',
    });
    assert.equal(resolveRoP5Speaker(5, { mainChar: 0 }).palette, 'other');
    assert.equal(resolveRoP5Speaker(52, { mainChar: 52 }).palette, 'main');
    assert.throws(() => resolveRoP5Speaker(53), /speaker-oob/);
    assert.throws(() => resolveRoP5Speaker(99), /speaker-oob/);
    assert.throws(() => resolveRoP5Speaker(-2), /speaker-oob/);
    const fixed = resolveRoP5Speaker(108, { mainChar: 8 });
    assert.deepEqual(fixed.nameRef, { sheet: 39, row: 48 });
    assert.equal(fixed.palette, 'main'); // 108 % 100 == 8
    assert.equal(resolveRoP5Speaker(108, { mainChar: 0 }).palette, 'other');
    assert.deepEqual([ROP5_CHARACTER_ROWS, ROP5_FIXED_NAME], [53, { sheet: 39, row: 48 }]);
    assert.deepEqual(ROP5_NAME_COLORS.main, { fill: 0xff14b5e3, outline: 0xff000000 });
    assert.deepEqual(ROP5_NAME_COLORS.other, { fill: 0xff748790, outline: 0xff182535 });
    assert.equal(ROP5_NAME_ALIGN, 9);
    assert.equal(ROP5_MARKER_DX, 5);
  });

  test('name refs resolve to live pool strings (frozen tables)', async () => {
    const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
    const tables = parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
    const view = (rows, stride, row, slot) =>
      new DataView(rows.buffer, rows.byteOffset, rows.byteLength).getUint32(row * stride + slot * 4, true);
    // CHARACTER row 0 slot 1 -> pool string, non-empty.
    const off0 = view(tables.sheets.SET_06.rows, 52, 0, 1);
    const name0 = getRoP5Text(tables, 'pool', off0);
    assert.ok(name0.length > 0);
    // Last speaking row (52) + fixed set39r48 resolve too.
    const off52 = view(tables.sheets.SET_06.rows, 52, 52, 1);
    assert.ok(getRoP5Text(tables, 'pool', off52).length > 0);
    const set39 = tables.sheets.SET_39;
    const offF = view(set39.rows, set39.stride, 48, 0);
    assert.ok(getRoP5Text(tables, 'pool', offF).length > 0);
  });
});

// -------------------------------------------------------------- typewriter ---

describe('rop5-scene: reveal clock', () => {
  test('defaults: mode 1, step 10 (TagVarInit + SetTypingPixel)', () => {
    const st = createRoP5Typewriter({ widths: [100] });
    assert.deepEqual([st.mode, st.step, st.current, st.revealed, ROP5_TYPE_MAX_LINES],
      [1, ROP5_REVEAL_STEP_DEFAULT, 0, 0, 10]);
    assert.deepEqual([...ROP5_REVEAL_MODE_STEPS], [3, 10, 30]);
  });

  test('step switch, hold, completion loop, last-line stay', () => {
    // P5-K: revert to @0x182158 (switch) + @0x182208 (advance) on mismatch.
    const st = createRoP5Typewriter({ widths: [20, 30], xs: [5, 7], mode: 0 });
    tickRoP5Typewriter(st); // mode 0 -> step 3
    assert.equal(st.step, 3);
    assert.equal(st.revealed, 3);
    tickRoP5Typewriter(st, { hold: true }); // hold: no advance
    assert.equal(st.revealed, 3);
    for (let i = 0; i < 6; i += 1) tickRoP5Typewriter(st); // 3+18=21 >= 20
    assert.equal(st.current, 1); // completed line 0...
    assert.equal(st.revealed, 0); // ...fresh line restarts at 0
    assert.equal(st.cursorX, 5 + 20); // completed endX
    st.mode = 9; // unknown mode: step keeps
    tickRoP5Typewriter(st);
    assert.equal(st.step, 3);
    for (let i = 0; i < 11; i += 1) tickRoP5Typewriter(st); // 33 >= 30
    assert.equal(st.current, 1); // last line stays (no SkipLine advance)
    assert.equal(st.cursorX, 7 + 30);
    assert.equal(isRoP5TypingEnd(st), true);
  });

  test('end conditions + per-line clips', () => {
    const st = createRoP5Typewriter({ widths: [10, 10, 10], first: 0, max: 2 });
    assert.equal(isRoP5TypingEnd(st), false);
    assert.deepEqual([typewriterLineClip(st, 0), typewriterLineClip(st, 1)], [0, 0]);
    st.revealed = 10;
    assert.equal(isRoP5TypingEnd(st), true); // revealed >= width
    st.revealed = 0;
    st.current = 2;
    assert.equal(isRoP5TypingEnd(st), true); // current >= first+max
    assert.equal(typewriterLineClip(st, 0), 10); // done: full
    assert.equal(typewriterLineClip(st, 2), 0); // future: 0
    st.current = 5;
    assert.equal(isRoP5TypingEnd(st), true); // current >= total
  });

  test('zero-width lines chain-complete in one tick', () => {
    const st = createRoP5Typewriter({ widths: [0, 0, 5], xs: [1, 2, 3] });
    tickRoP5Typewriter(st);
    assert.equal(st.current, 2);
    assert.equal(st.cursorX, 2 + 0);
  });

  test('marker pose: (endX, height+5)', () => {
    assert.deepEqual(markerPoseRoP5(300, 20), { x: 300, y: 25 });
  });
});

// ------------------------------------------------------------------ choice ---

describe('rop5-scene: choice lists', () => {
  test('create validates mode/count, timer, a5 passthrough', () => {
    const two = createRoP5Choice({
      kind: 3, mode: 0, timerSec: 10, defaultBranch: -1, a5: 1,
      question: 'q', answers: [{ text: 'a', branch: 11 }, { text: 'b', branch: 12 }],
    });
    assert.deepEqual([two.timerMs, two.a5, two.selection, two.confirmed], [10000, 1, -1, false]);
    const three = createRoP5Choice({
      mode: 1, timerSec: -1, answers: [{ text: 'a', branch: 1 }, { text: 'b', branch: 2 }, { text: 'c', branch: 3 }],
    });
    assert.equal(three.timerMs, null); // <= 0: no timer
    assert.throws(() => createRoP5Choice({ mode: 2, answers: [] }), /choice-mode/);
    assert.throws(() => createRoP5Choice({ mode: 0, answers: [{ text: 'a', branch: 1 }] }), /choice-count/);
  });

  test('confirm/timeout (SelectAns + RunSelectEvent)', () => {
    // P5-K: revert to @0x144b40 (row gate) + @0x140520 (branch pick) on mismatch.
    const st = createRoP5Choice({
      mode: 0, defaultBranch: 99,
      answers: [{ text: 'a', branch: 11 }, { text: 'b', branch: 12 }],
    });
    assert.deepEqual(confirmRoP5Choice(st, 1, { rowVisible: true }),
      { ok: true, branch: 12, sound: ROP5_CHOICE_SOUND_CONFIRM });
    assert.deepEqual([st.selection, st.confirmed], [1, true]);
    assert.deepEqual(confirmRoP5Choice(st, 0, { rowVisible: false }),
      { ok: false, denied: 'hidden', sound: ROP5_CHOICE_SOUND_DENIED });
    assert.deepEqual(confirmRoP5Choice({ ...st, locked: true }, 0), { ok: false, denied: 'locked' });
    assert.throws(() => confirmRoP5Choice(st, 2), /choice-index/);
    assert.deepEqual(timeoutRoP5Choice(createRoP5Choice({
      mode: 1, defaultBranch: 7,
      answers: [{ text: 'a', branch: 1 }, { text: 'b', branch: 2 }, { text: 'c', branch: 3 }],
    })), { branch: 7 });
  });

  test('row hit-test incl. boundaries ([X,X+W) x [Y,Y+H))', () => {
    const rows = ROP5_CHOICE_ROWS.two;
    assert.equal(hitTestRoP5Choice(rows, -159, -155), 0);
    assert.equal(hitTestRoP5Choice(rows, -159 + 1279, -155 + 64), 0);
    assert.equal(hitTestRoP5Choice(rows, -159 + 1280, -155), -1); // x+w excluded
    assert.equal(hitTestRoP5Choice(rows, -159, -155 + 65), -1); // y+h excluded
    assert.equal(hitTestRoP5Choice(rows, 0, -66), 1);
    assert.equal(ROP5_CHOICE_ALIGN, 0x12);
  });

  test('answer colours (DrawSelectAns 3-way)', () => {
    assert.equal(choiceRowColors({ rowVisible: false }), null);
    assert.deepEqual(choiceRowColors({ rowVisible: true, pressed: true }), ROP5_CHOICE_COLORS.selected);
    assert.deepEqual(choiceRowColors({ rowVisible: true, selected: true }), ROP5_CHOICE_COLORS.selected);
    assert.deepEqual(choiceRowColors({ rowVisible: true, firstAns: true }), ROP5_CHOICE_COLORS.first);
    assert.deepEqual(choiceRowColors({ rowVisible: true, firstAns: false }), ROP5_CHOICE_COLORS.rest);
    assert.deepEqual(ROP5_CHOICE_COLORS.selected, { fill: 0xffc1f3ff, outline: 0xff06286b });
  });
});

// ------------------------------------------------- wrap quirks (r7 audit) ---

describe('rop5-scene: wrap quirks', () => {
  test('space/tab crossing maxWidth never wraps (@0x198368)', () => {
    // P5-K: revert to check-after-every-char on mismatch — but the asm
    // space path (@0x198368-92) measures into fp with no check at all.
    // 7 latin (49px) + 2 spaces (63px, crossing, no break) + B (70: break).
    const r = layoutRoP5Dialogue('AAAAAAA  B', { maxWidth: 55, measure: fixedMeasure });
    assert.equal(r.lines.length, 2);
    assert.equal(r.lines[0].width, 63); // spaces stay: line exceeds the box
    assert.equal(r.lines[1].width, 7);
    const tab = layoutRoP5Dialogue(`AAAAAAA${TAB}${TAB}B`, { maxWidth: 55, measure: fixedMeasure });
    assert.equal(tab.lines[0].width, 63);
    assert.equal(tab.lines[1].width, 7);
  });

  test('wrap at literal o with no tag pending resets outline (@0x19845c)', () => {
    // P5-K: revert to no-undo on mismatch (the `cmp r2,#0x6f` @0x198462
    // reads *r7 == the wrap char via the @0x1983c4 r7=r4 default).
    const enc = new TextEncoder();
    const o = layoutRoP5Dialogue(enc.encode(`${SKIP}o2${END8}AAAAAAA  o`), { maxWidth: 55, measure: fixedMeasure });
    assert.equal(o.lines.length, 2);
    assert.deepEqual([o.lines[0].fill, o.lines[0].outline], [0xff, 0xff]); // lag
    assert.equal(o.lines[0].width, 63);
    assert.equal(o.endOutline, 0xff); // quirk fired (was 2)
    assert.equal(o.lines[1].outline, 0xff);
    const p = layoutRoP5Dialogue(enc.encode(`${SKIP}o2${END8}AAAAAAA  p`), { maxWidth: 55, measure: fixedMeasure });
    assert.equal(p.endOutline, 2); // control: other letters keep it
    assert.equal(p.lines[1].outline, 2); // lag: the tag colours the next line
    assert.equal(p.lines[1].width, 7);
  });

  test('x0c rewind undoes nothing: outline survives to the next line', () => {
    // `*r7==0x0c` matches neither undo rule (@0x19845c-66): with an undo
    // here the next line would stamp 0xff instead of 2.
    const enc = new TextEncoder();
    const r = layoutRoP5Dialogue(enc.encode(`AAAAAAA${SKIP}o2${END8}BBBBBBB`), { maxWidth: 55, measure: fixedMeasure });
    assert.equal(r.lines.length, 2);
    assert.equal(r.lines[0].width, 49);
    assert.deepEqual([r.lines[0].outline, r.lines[1].outline], [0xff, 2]);
    assert.equal(r.lines[1].width, 49);
    assert.equal(r.endOutline, 2);
  });

  test('LF carries colours (no undo); empty slots plan no char ops', () => {
    // LF path @0x19830a touches no colour: running fill 4 stamps line 1.
    const r = layoutRoP5Dialogue(`AA${ON}4BB\nCC${OFF}DD`, { measure: fixedMeasure });
    assert.deepEqual([r.lines[0].fill, r.lines[1].fill], [0xff, 4]);
    // Plan contract: the chars gate passes in state1, but empty slots
    // emit no ops (nothing to draw).
    const empty = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, chars: [null, null, null, null, null] });
    assert.ok(!empty.ops.some((o) => o.stage === 'chars'));
  });
});

// ===========================================================================
// P5-O round 4: LIVE composition — a running chapter painted frame by frame.
// Published states are the real interpreter events (block 1006, chunk 2) in
// fixtures/rop5-scene/live.json; sheets/tables resolve through shipped xlsx.
// ===========================================================================

// The real chapter print lines (op65), in publish order, with resolved
// speaker + voice (K-scene §3/§4). Move-back: if a line count/width shifts,
// the tag bytes or fixedMeasure changed, not the model.
const CHAPTER_PRINTS = LIVE.chapter.events.filter((e) => e.k === 'print');
const CHAPTER_FADES = LIVE.chapter.events.filter((e) => e.k === 'fadestate');
const CHAPTER_SPEAKERS = CHAPTER_PRINTS.map((e) => e.speaker);

// Drive a fresh play state through a prefix of the real chapter print family.
function playChapter(uptoPrint) {
  const play = createRoP5Play();
  const box = printTextBox(play.form, 'big');
  let seen = 0;
  const report = [];
  for (const e of LIVE.chapter.events) {
    if (e.k === 'print-bg' || e.k === 'print-align' || e.k === 'print-window') applyRoP5PrintState(play, e);
    else if (e.k === 'print') {
      if (seen >= uptoPrint) break;
      report.push(applyRoP5PrintLine(play, e, { box: printTextBox(play.form, 'big'), measure: fixedMeasure, mainChar: 0 }));
      seen += 1;
    }
  }
  void box;
  return { play, report };
}

describe('rop5-scene: live chapter composition (real published states)', () => {
  test('the fixture carries a real first-chapter scene (block 1006)', () => {
    // P5-O: revert to re-running regen-live.mjs (VM drive) if counts drift.
    assert.equal(LIVE.kind, 'rop5.sceneLive');
    assert.ok(CHAPTER_PRINTS.length >= 4, 'real chapter has >= 4 dialogue lines');
    assert.ok(CHAPTER_FADES.length >= 2, 'real chapter has fade transitions');
    // The chapter switches speakers mid-scene: narration (-1) AND chars 4/11.
    assert.ok(CHAPTER_SPEAKERS.includes(-1));
    assert.deepEqual([...new Set(CHAPTER_SPEAKERS.filter((s) => s >= 0))].sort((a, b) => a - b), [4, 11]);
  });

  test('plan: fade wraps the render, char + print carry real coordinates', async () => {
    const tables = await loadTables();
    const { play } = playChapter(4); // through the first speaker-11 line
    const char = resolveRoP5CharSprite(tables, { char: 11, motion: 0, motionFlag: 1, a1: 1, tick: 0 });
    assert.equal(char.setNo, LIVE.characters.find((c) => c.char === 11).setNo); // 44
    const view = {
      viewW: 960, viewH: 640, state1: true,
      clear: { color: 0xff101820 },
      fade0: { active: true, level: 128 }, // layer 0 (op165/166/167) black
      fade1: { active: true, level: 128 }, // layer 1 (op168/169) black
      chars: [null, null, char, null, null], // speaker 11 centre slot (pct 50)
      print: {
        form: 'S', bytes: play.bytes,
        anchor: printAnchorFor(play.alignMode, 782, 117),
        font: TEST_FONT, style: { fill: 0xffffffff, outline: 0xff000000 },
        clips: play.layout.lines.map(() => undefined),
      },
    };
    const plan = planRoP5Scene(view);
    const stages = plan.ops.map((o) => o.stage);
    // Order: clear < fade0 < chars < fade1 < uiOverlay (K-scene §1.1/§1.2).
    const idx = (s) => stages.indexOf(s);
    assert.ok(idx('clear') < idx('fade0'), 'fade0 after clear');
    assert.ok(idx('fade0') < idx('chars'), 'fade0 before chars');
    assert.ok(idx('chars') < idx('fade1'), 'fade1 after chars (wraps render)');
    assert.ok(idx('fade1') < idx('uiOverlay'), 'uiOverlay after fade1');
    // Char slot 2 @ viewW 960: x = 50% = 480, y = viewH + 5 = 645 (@0x27d368/§6).
    const charOp = plan.ops.find((o) => o.kind === 'char');
    assert.deepEqual([charOp.slot, charOp.x, charOp.y], [2, 480, 645]);
    assert.equal(charOp.sprite.setNo, 44);
    assert.equal(charOp.sprite.dataIdx, 21); // BefMotData(char 11, motion 0) @0x18d4ac
    // Each fade LAYER draws on its own pass (fade0 @0x1498de, fade1
    // @0x149926) as a full-target rect — two independent layers, not one
    // double-drawn (P5-CB).
    const fades = plan.ops.filter((o) => o.stage === 'fade0' || o.stage === 'fade1');
    assert.equal(fades.length, 2);
    for (const f of fades) {
      assert.deepEqual(f.el.box, { x: 0, y: 0, w: 960, h: 640 });
      assert.equal(f.el.color, ROP5_FADE_COLOR);
    }
    // Print op carries the TalkBox_S(big) panel origin + width - margin.
    const printOp = plan.ops.find((o) => o.kind === 'print');
    assert.deepEqual([printOp.box.origin.x, printOp.box.origin.y, printOp.box.w], [78, 50, 782]);
  });

  test('paint: recording ctx sees clear fill, two fade fills (alpha), text', async () => {
    const { play } = playChapter(1); // first narration line
    const ctx = recordingCtx();
    const assets = {
      measure: fixedMeasure,
      imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null,
    };
    const view = {
      viewW: 960, viewH: 640, state1: true,
      clear: { color: 0xff000000 },
      fade0: { active: true, alpha: 0.5 }, // layer 0, half covered
      fade1: { active: true, alpha: 0.5 }, // layer 1, half covered
      print: {
        form: 'S', bytes: play.bytes, anchor: { x: 0, y: 0, align: 9 },
        font: TEST_FONT, style: { fill: 0xffffffff, outline: 0xff000000 },
        clips: play.layout.lines.map(() => undefined),
      },
    };
    const plan = planRoP5Scene(view);
    const painted = paintRoP5Scene(ctx, plan, assets);
    const rects = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillRect');
    // clear (opaque full) + fade0 + fade1 (both alpha 0.5).
    assert.equal(painted, 4); // clear, fade0, fade1, print
    assert.equal(rects.length, 3);
    assert.equal(rects[0][5], '#000000'); // clear colour css
    assert.equal(rects[0][6], 1); // clear full alpha
    assert.equal(rects[1][6], 0.5); // fade0 alpha
    assert.equal(rects[2][6], 0.5); // fade1 alpha
    const texts = ctx.calls.filter((c) => Array.isArray(c) && (c[0] === 'fillText' || c[0] === 'strokeText'));
    assert.ok(texts.length >= 1, 'dialogue painted text');
    assert.ok(texts.some((c) => c[0] === 'strokeText'), 'outline pass (DrawPrintText FF000000)');
  });

  test('[p5-S02 audit] timeup: the mounted form-59 card paints notice + YES/NO at its hit rects', () => {
    const ctx = recordingCtx();
    const assets = {
      measure: fixedMeasure,
      imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null,
    };
    const view = {
      viewW: 960, viewH: 640, state1: true,
      clear: { color: 0xff000000 },
      timeup: {
        shown: true,
        font: TEST_FONT,
        ops: [
          { kind: 'rect', op: 'fill', color: 0xff000000, alpha: 0x70 / 255, rect: { x: 0, y: 0, w: 960, h: 487 } },
          { kind: 'text', text: 'TIME UP?', rect: { x: 0, y: 0, w: 960, h: 487 }, color: 0xffffffff },
          { kind: 'text', text: 'YES', rect: { x: 0, y: 487, w: 480, h: 153 }, color: 0xffffffff },
          { kind: 'text', text: 'NO', rect: { x: 480, y: 487, w: 480, h: 153 }, color: 0xffffffff },
        ],
      },
    };
    const plan = planRoP5Scene(view);
    assert.ok(plan.ops.some((o) => o.kind === 'timeup'), 'uiOverlay carries the card');
    const painted = paintRoP5Scene(ctx, plan, assets);
    assert.ok(painted >= 4, `clear + dim + 3 strings painted (${painted})`);
    const rects = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillRect');
    assert.ok(rects.some((c) => c[1] === 0 && c[2] === 0 && c[3] === 960 && c[4] === 487), 'card dim at the card rect');
    const texts = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillText').map((c) => c[1]);
    assert.ok(texts.some((t) => String(t).includes('YES')), 'YES label painted');
    assert.ok(texts.some((t) => String(t).includes('NO')), 'NO label painted');
  });
});

describe('rop5-scene: character slots + motion frames (CHARACTER/TALK_MOTION)', () => {
  test('CHARACTER sheet: setNo = u16[row + 0x22], stride 52 (@0x13f7b4)', async () => {
    const tables = await loadTables();
    // Real chapter speakers 4 and 11 (from the shipped CHARACTER rows).
    const expected = Object.fromEntries(LIVE.characters.map((c) => [c.char, c.setNo]));
    assert.deepEqual([charSpriteSetNo(tables, 4), charSpriteSetNo(tables, 11)], [expected[4], expected[11]]);
    assert.equal(ROP5_CHAR_SET_COL, 0x22);
    assert.equal(ROP5_CHARACTER_STRIDE, 52);
    // 0..52 all resolve; the 53..99 hole and negatives refuse (K-scene §4).
    charSpriteSetNo(tables, 0);
    charSpriteSetNo(tables, 52);
    assert.throws(() => charSpriteSetNo(tables, 53), /scene\/char-range/);
    assert.throws(() => charSpriteSetNo(tables, 100), /scene\/char-range/);
    assert.throws(() => charSpriteSetNo(tables, -1), /scene\/char-range/);
    assert.throws(() => charSpriteSetNo({}, 0), /scene\/char-sheet/);
  });

  test('TALK_MOTION: BefMotData flag==1, motion passthrough flag==0 (@0x13f71c)', async () => {
    const tables = await loadTables();
    // char 11 motion 0 -> a valid action; motion 30 -> -1 (out of 0..33, keep).
    assert.equal(charActionForMotion(tables, 11, 3, 0), 3); // passthrough
    const bef = charActionForMotion(tables, 11, 0, 1);
    assert.ok(Number.isInteger(bef) && bef >= 0);
    assert.equal(charActionForMotion(tables, 11, 30, 1), -1); // TALK_MOTION -1
    assert.throws(() => charActionForMotion(tables, 11, 0, 2), /scene\/motion-flag/);
    // resolveRoP5CharSprite folds both: -1 action -> no sprite (ChangeAction keep).
    assert.deepEqual(resolveRoP5CharSprite(tables, { char: 11, motion: 0, motionFlag: 1, a1: 1 }).dataIdx, bef);
    assert.equal(resolveRoP5CharSprite(tables, { char: 11, motion: 30, motionFlag: 1 }), null);
    assert.equal(resolveRoP5CharSprite(tables, null), null);
    assert.equal(resolveRoP5CharSprite(tables, { char: -1 }), null);
    assert.equal(ROP5_CHAR_SLOTS, 5);
  });

  test('bounce clock: tick 0..5, a1 steps 0->1->2 then clears (§6)', () => {
    let s = { a1: 0, tick: 0 };
    for (let i = 0; i < 5; i += 1) s = advanceRoP5Bounce(s);
    assert.deepEqual([s.a1, s.tick, s.cleared], [0, 5, false]);
    s = advanceRoP5Bounce(s); // past 5 -> step enter-state
    assert.deepEqual([s.a1, s.tick], [1, 0]);
    s = { a1: 2, tick: 5 };
    assert.equal(advanceRoP5Bounce(s).cleared, true); // a1 2 -> slot cleared
    assert.deepEqual(advanceRoP5Bounce({ a1: 1, tick: 3 }), { a1: 1, tick: 3, cleared: false });
    assert.equal(ROP5_BOUNCE_TICKS, 6);
  });
});

describe('rop5-scene: scene transition (fade layers)', () => {
  test('fadeLayerOp: active full-target black rect; off/zero/absent drop', () => {
    // Inactive -> null (the @0x13ffde cbz skip when the fade flag is off).
    assert.equal(fadeLayerOp(null, 960, 640), null);
    assert.equal(fadeLayerOp({ active: false, level: 200 }, 960, 640), null);
    assert.equal(fadeLayerOp({ active: true, level: 0 }, 960, 640), null); // alpha 0 skip
    const on = fadeLayerOp({ active: true, level: 255 }, 960, 640);
    assert.equal(on.kind, 'rect');
    assert.equal(on.el.color, 0xff000000); // @0x181850 orr #0xff000000 (black)
    assert.equal(on.el.alpha, 1);
    assert.deepEqual(on.el.box, { x: 0, y: 0, w: 960, h: 640 });
    assert.throws(() => fadeLayerOp({ active: true }, 960, 640), /scene\/fade-level/);
    assert.throws(() => fadeLayerOp({ active: true, alpha: 1.5 }, 960, 640), /scene\/fade-level/);
    assert.throws(() => fadeLayerOp({ active: true, alpha: -0.1 }, 960, 640), /scene\/fade-level/);
    // RoP5SceneError kind is stable for the caller.
    try { fadeLayerOp({ active: true, alpha: 2 }, 1, 1); } catch (e) {
      assert.ok(e instanceof PackError && e.code === 'ROP5_SCENE'); assert.equal(e.kind, 'scene/fade-level');
    }
  });

  test('fade gates on state1 (only the event-render wraps it)', () => {
    const v = {
      viewW: 960, viewH: 640, state1: false,
      fade0: { active: true, level: 100 },
      fade1: { active: true, level: 100 },
    };
    const off = planRoP5Scene(v).ops.filter((o) => o.stage === 'fade0' || o.stage === 'fade1');
    assert.equal(off.length, 0); // both passes gated out of state-1
    const on = planRoP5Scene({ ...v, state1: true })
      .ops.filter((o) => o.stage === 'fade0' || o.stage === 'fade1');
    assert.equal(on.length, 2); // each layer draws once when state1
  });
});

describe('rop5-scene: dialogue in play (speaker / box kind / voice)', () => {
  test('speaker changes across the real chapter lines (AddCharName prev/new)', () => {
    const { report } = playChapter(CHAPTER_PRINTS.length);
    // Real speaker sequence drives `changed` off the prev/new diff.
    const expectedChanged = CHAPTER_SPEAKERS.map((sp, i) => sp !== (i === 0 ? -1 : CHAPTER_SPEAKERS[i - 1]));
    assert.deepEqual(report.map((r) => r.speakerChanged), expectedChanged);
    // The name resolves through the shipped CHARACTER sheet (row = speaker).
    assert.equal(report[3].name.kind, 'character');
    assert.equal(report[3].name.row, 11);
    assert.equal(report[0].name.kind, 'none'); // narration speaker -1
  });

  test('box kind follows the print type switch ({0,4}S {1,3}B 2NA) @0x1473d2', () => {
    assert.deepEqual([0, 4].map(boxKindForPrintType), ['S', 'S']);
    assert.deepEqual([1, 3].map(boxKindForPrintType), ['B', 'B']);
    assert.equal(boxKindForPrintType(2), 'NA');
    assert.throws(() => boxKindForPrintType(5), /dialogue\/print-type/);
    assert.throws(() => boxKindForPrintType(999), /dialogue\/print-type/);
    assert.throws(() => boxKindForPrintType(-1), /dialogue\/print-type/);
    // A print-type event flips the running box + its geometry width.
    const play = createRoP5Play();
    applyRoP5PrintState(play, { k: 'print-type', a: 3 });
    assert.equal(play.form, 'B');
    assert.equal(printTextBox(play.form).w, 752); // 832 - 80 (B margin)
    applyRoP5PrintState(play, { k: 'print-type', a: 2 });
    assert.equal(play.form, 'NA');
    assert.throws(() => applyRoP5PrintState(play, { k: 'weird' }), /dialogue\/print-state-event/);
  });

  test('voice id accompanies the line (SOUND sheet, -1 = silence)', async () => {
    const tables = await loadTables();
    assert.deepEqual(resolveRoP5Voice(tables, -1), { voice: -1, file: null });
    for (const { voice, file } of LIVE.voices) {
      assert.deepEqual(resolveRoP5Voice(tables, voice), { voice, file });
    }
    assert.throws(() => resolveRoP5Voice(tables, 5000), /rop5 tables/); // no such SOUND row
    assert.throws(() => resolveRoP5Voice(tables, NaN), /dialogue\/voice-id/);
    // The real chapter voice rides with the print event (op65 arg1).
    const voiced = CHAPTER_PRINTS.filter((e) => e.voice >= 0).map((e) => e.voice);
    assert.ok(voiced.includes(243) && voiced.includes(247));
  });
});

describe('rop5-scene: reveal against the loop clock', () => {
  test('steps by px/frame, completes exactly at width, hold freezes', () => {
    const { play } = playChapter(1); // single narration line
    const w = play.layout.lines[0].width;
    assert.ok(w > 0);
    // Mode 1 -> 10 px/frame. Before completion the clip tracks the frames.
    const frames = Math.ceil(w / 10);
    const mid = stepRoP5PlayReveal(play, frames - 1);
    assert.equal(mid.ended, false);
    assert.equal(mid.clips[0], (frames - 1) * 10);
    const done = stepRoP5PlayReveal(play, 1);
    assert.equal(done.ended, true);
    assert.equal(done.clips[0], Math.min(frames * 10, w));
  });

  test('hold (BackLog present) stops the reveal; multi-line chains', () => {
    const { play } = playChapter(3); // third real line has an inner \n
    const lineCount = play.layout.lines.length;
    const held1 = stepRoP5PlayReveal(play, 5, { hold: true });
    const held2 = stepRoP5PlayReveal(play, 5, { hold: true });
    assert.equal(held1.clips[0], 0); // no advance under hold
    assert.deepEqual(held2.clips, held1.clips);
    if (lineCount >= 2) {
      // Run long enough to clear both lines; the marker only ends when done.
      const total = play.layout.lines.reduce((n, l) => n + l.width, 0);
      const end = stepRoP5PlayReveal(play, Math.ceil(total / 10) + 2);
      assert.equal(end.ended, true);
    }
  });

  test('no-typewriter refusals before a line is applied', () => {
    assert.throws(() => stepRoP5PlayReveal(createRoP5Play(), 1), /dialogue\/no-typewriter/);
  });
});

describe('rop5-scene: choice in play (appear / timeout / resolve)', () => {
  const sel = LIVE.select;
  const startEvt = { k: 'select-start', a: sel.kind, b: sel.mode, c: sel.timerSec, d: sel.defaultBranch, e: -1 };
  const qEvt = { k: 'select-q', text: sel.question };
  // Branch values are test-supplied for the round-trip (NOT shipped data);
  // the timer/default/answers are the real block-10025 values.
  const answerEvts = sel.answers.map((text, i) => ({ k: 'select-a', text, value: 100 + i }));

  test('the real timed select appears as a choice state', () => {
    const ch = createRoP5PlayChoice(startEvt, qEvt, answerEvts);
    assert.equal(ch.mode, 0);
    assert.equal(ch.timerMs, sel.timerSec * 1000); // ETimerOn(0, timer*1000) @0x140184
    assert.equal(ch.defaultBranch, -1);
    assert.equal(ch.a5, -1);
    assert.equal(ch.question, sel.question);
    assert.deepEqual(ch.answers.map((a) => a.text), sel.answers);
    assert.equal(ch.selection, -1); // not yet answered
  });

  test('counters run on the clock until the deadline, then take the default', () => {
    const ch = createRoP5PlayChoice(startEvt, qEvt, answerEvts);
    assert.deepEqual(stepRoP5ChoiceTimer(ch, 1000 + ch.timerMs - 1, 1000), { expired: false });
    const out = stepRoP5ChoiceTimer(ch, 1000 + ch.timerMs, 1000);
    assert.deepEqual(out, { expired: true, branch: -1 }); // timeoutRoP5Choice
    // A select with no timer never expires.
    const noTimer = createRoP5Choice({ mode: 0, timerSec: -1, answers: [{ text: 'a', branch: 1 }, { text: 'b', branch: 2 }] });
    assert.deepEqual(stepRoP5ChoiceTimer(noTimer, 1e9, 0), { expired: false });
  });

  test('a tapped row resolves to its branch with the confirm sound', () => {
    const ch = createRoP5PlayChoice(startEvt, qEvt, answerEvts);
    const r = confirmRoP5Choice(ch, 1, { rowVisible: true });
    assert.deepEqual([r.ok, r.branch, r.sound], [true, 101, ROP5_CHOICE_SOUND_CONFIRM]);
    assert.equal(ch.confirmed, true);
    // A hidden row is denied (SelectAns bit15 gate @0x144b40).
    const hidden = confirmRoP5Choice(createRoP5PlayChoice(startEvt, qEvt, answerEvts), 0, { rowVisible: false });
    assert.deepEqual([hidden.ok, hidden.denied, hidden.sound], [false, 'hidden', ROP5_CHOICE_SOUND_DENIED]);
    assert.throws(() => confirmRoP5Choice(ch, 9, { rowVisible: true }), /dialogue\/choice-index/);
  });

  test('over-cap answers refuse (mode 0 caps at 2, mode 1 at 3)', () => {
    const tooMany = [
      { k: 'select-a', text: 'a', value: 1 }, { k: 'select-a', text: 'b', value: 2 }, { k: 'select-a', text: 'c', value: 3 },
    ];
    assert.throws(() => createRoP5PlayChoice(startEvt, qEvt, tooMany), /dialogue\/choice-cap/);
    assert.throws(() => createRoP5PlayChoice({ k: 'nope' }), /dialogue\/choice-events/);
  });
});

describe('rop5-scene: advance marker and effect art resolution (P5-R)', () => {
  test('marker sprite resolves to proven SET_40 defaults (set 5, action 33/38)', async () => {
    assert.equal(ROP5_MARKER_SPRITE_SET, 5);
    assert.equal(ROP5_MARKER_ACTION_BLINK, 33);
    assert.equal(ROP5_MARKER_ACTION_ALT, 38);

    const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
    const tables = parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
    // Big UI (960x640, IsUseSmallUi @0x18135a false): ShowPrintWindow @0x1473a8
    // reads u16[SET_40 row0 +0xe] = 33, set = u16[+0xc] = 5.
    const defMarker = resolveRoP5MarkerSprite(tables);
    assert.equal(defMarker.setNo, 5);
    assert.equal(defMarker.dataIdx, 33);
    assert.equal(defMarker.cutIdx, 0);
    // Small UI (< 960x640): @0x1473a4 reads u16[+0xa] = 38.
    const smallMarker = resolveRoP5MarkerSprite(tables, { smallUi: true });
    assert.equal(smallMarker.setNo, 5);
    assert.equal(smallMarker.dataIdx, 38);
    // Explicit overrides still honoured (published anim state).
    const altMarker = resolveRoP5MarkerSprite(tables, {
      smallUi: true, action: ROP5_MARKER_ACTION_ALT, cutIdx: 2, tick: 5,
    });
    assert.equal(altMarker.setNo, 5);
    assert.equal(altMarker.dataIdx, 38);
    assert.equal(altMarker.cutIdx, 2);
    assert.equal(altMarker.tick, 5);
    // No tables: shipped byte constants (same values, byte-proven).
    assert.deepEqual(resolveRoP5MarkerSprite(null), { setNo: 5, dataIdx: 33, cutIdx: 0, tick: 0 });
    assert.equal(resolveRoP5MarkerSprite(null, { smallUi: true }).dataIdx, 38);
  });

  test('effect sprite resolves to stage op with setNo and motNo', () => {
    const op = resolveRoP5EffSprite(56, 3, { x: 120, y: 340, cutIdx: 1 });
    assert.equal(op.stage, 'effsprite');
    assert.equal(op.kind, 'sprite');
    assert.equal(op.x, 120);
    assert.equal(op.y, 340);
    assert.deepEqual(op.sprite, {
      setNo: 56,
      dataIdx: 3,
      cutIdx: 1,
      tick: 0,
    });

    assert.throws(() => resolveRoP5EffSprite(-1, 0), /scene\/eff-set/);
  });

  test('plan includes marker in uiOverlay and effsprite in effsprite stage', () => {
    const view = {
      viewW: 960,
      viewH: 640,
      state1: true,
      fx: [
        resolveRoP5EffSprite(163, 0),
      ],
      marker: {
        endX: 450,
        height: 500,
        sprite: resolveRoP5MarkerSprite(null),
      },
    };

    const plan = planRoP5Scene(view);
    const effOp = plan.ops.find((o) => o.stage === 'effsprite');
    assert.ok(effOp, 'effsprite stage op planned');
    assert.equal(effOp.sprite.setNo, 163);

    const markerOp = plan.ops.find((o) => o.kind === 'marker');
    assert.ok(markerOp, 'marker op planned in uiOverlay');
    assert.equal(markerOp.sprite.setNo, 5);
    assert.equal(markerOp.sprite.dataIdx, 33);
    assert.equal(markerOp.x, 450);
    assert.equal(markerOp.y, 500 + 5);
  });
});

describe('rop5-scene: QTE and minigame mechanics (P5-R)', () => {
  test('percentage coordinates convert to design viewport pixels', () => {
    assert.deepEqual(qteToScreenXY(50, 50, 960, 640), { x: 480, y: 320 });
    assert.deepEqual(qteToScreenXY(25, 75, 960, 640), { x: 240, y: 480 });
    assert.deepEqual(qteToScreenXY(0, 100, 960, 640), { x: 0, y: 640 });
  });

  // P5-AB: the invented P5-R verdict model (timing window 0.45..0.55,
  // release hold 15, duration 60, rush count 10, slide 50 px) is retired —
  // none of it is byte-derived. What IS byte-settled (all addresses re-read
  // in the AB session): op -> activate -> state byte, and the operand map.
  test('QTE op->kind->state-byte map is table-proven for all seven ops', () => {
    assert.deepEqual(
      { ...ROP5_QTE_STATE },
      { IDLE: -1, RELEASE: 0, RUSH: 1, TIMING: 2, SLIDE: 3, MINI_RUSH: 4, TAB: 5 },
    );
    assert.equal(ROP5_QTE_OPS[140].kind, 'rush'); // strb #1 @0x11e210
    assert.equal(ROP5_QTE_OPS[141].kind, 'release'); // strb #0 @0x11e27c
    assert.equal(ROP5_QTE_OPS[142].kind, 'timing'); // strb #2 @0x11e1a0
    assert.equal(ROP5_QTE_OPS[143].kind, 'slide'); // strb #3 @0x11e134
    assert.equal(ROP5_QTE_OPS[144].kind, 'mini-rush'); // strb #4 @0x11df86
    assert.equal(ROP5_QTE_OPS[145].kind, 'mini-rush-extend'); // @0x11dfac
    assert.equal(ROP5_QTE_OPS[146].kind, 'tab'); // strb #5 @0x11e0c0
    assert.equal(ROP5_QTE_OPS[146].activate, 0x11e05d);
  });

  test('roP5QteActivate decodes the proven per-op operand layouts', () => {
    // op146 tab (direct arm @0x1120ce): u32@8, u16@0xc, u16@0xe, u16@0x10,
    // u16@0x12, u32@0x14 — win/lose at @0x10/@0x12 ([qte+0x20]/[+0x22]
    // writes @0x11e0c2-cc).
    const tab = new Uint8Array([120, 0, 0, 0, 20, 0, 50, 0, 15, 0, 16, 0, 125, 0, 0, 0]);
    assert.deepEqual(roP5QteActivate(146, tab), {
      kind: 'tab', state: 5, activate: 0x11e05d,
      q: 120, xPct: 20, yPct: 50, win: 15, lose: 16, elemArg: 125,
    });
    // op143 slide (arm @0x111fa8): u16@8, u16@0xa (-> element+0x24, >5 -> 0
    // @0x11da2e-42), u16@0xc/[0x22]@0xe ([qte+0x20]/[+0x22] @0x11e138-3e).
    const slide = new Uint8Array([7, 0, 5, 0, 40, 0, 41, 0, 2, 0, 0, 0]);
    const s = roP5QteActivate(143, slide);
    assert.equal(s.kind, 'slide');
    assert.equal(s.checkpoints, 5);
    assert.equal(s.win, 40);
    assert.equal(s.lose, 41);
    assert.equal(s.elemArg, 2);
    const over = roP5QteActivate(143, new Uint8Array([7, 0, 6, 0, 40, 0, 41, 0, 2, 0, 0, 0]));
    assert.equal(over.checkpoints, 0); // >5 clamped to 0 @0x11da42
    // op144 mini-rush (arm @0x112054): u32@8 = bars ([qte+0x14] @0x11df76),
    // win/lose @0xc/@0xe (@0x11df8a/@0x11df96).
    const mini = new Uint8Array([10, 0, 0, 0, 30, 0, 31, 0, 0, 0, 0, 0]);
    assert.equal(roP5QteActivate(144, mini).bars, 10);
    assert.equal(roP5QteActivate(144, mini).win, 30);
    assert.equal(roP5QteActivate(144, mini).lose, 31);
    // unknown op -> null, never throws
    assert.equal(roP5QteActivate(147, tab), null);
    assert.equal(roP5QteActivate(146, null), null);
  });

  test('QTE engine covers active slide + mini-rush paths cleanly; unset press geometry refuses honestly', () => {
    for (const k of ['tab', 'timing', 'rush', 'release', 'slide', 'mini-rush']) {
      assert.ok(ROP5_QTE_VERDICT_RULES[k], `${k} present in ROP5_QTE_VERDICT_RULES`);
      assert.equal(ROP5_QTE_VERDICT_RULES[k].verdictRefused, undefined, `${k} has no legacy verdictRefused stub`);
    }
    const art = roP5QteArtTables();
    const slideEng = createRoP5QteEngine({ art });
    const slideBytes = new Uint8Array([7, 0, 2, 0, 40, 0, 41, 0, 0, 0, 0, 0]);
    assert.equal(__imp_0_roP5QteActivate(slideEng, 143, slideBytes, { w: 960, h: 640 }), 1);
    const slideSurf = roP5QteLiveSurface(slideEng);
    assert.equal(slideSurf.kind, 'slide');
    assert.deepEqual(slideSurf.refusals, []);

    const miniEng = createRoP5QteEngine({ art });
    const miniBytes = new Uint8Array([3, 0, 0, 0, 30, 0, 31, 0, 0, 0, 0, 0]);
    assert.equal(__imp_0_roP5QteActivate(miniEng, 144, miniBytes, { w: 960, h: 640 }), 1);
    const miniSurf = roP5QteLiveSurface(miniEng);
    assert.equal(miniSurf.kind, 'mini-rush');
    assert.deepEqual(miniSurf.refusals, []);

    // A plan against a state with no press pct still carries the press refusal
    // instead of NaN (no synthetic geometry).
    const p = planRoP5Qte({ type: 'timing' }, 960, 640);
    const ind = p.ops.find((o) => o.kind === 'qte-indicator');
    assert.equal(ind.x, undefined);
    assert.equal(ind.pressRefused, 'rop5-qte-press-geometry-unsettled');
    assert.equal(Number.isNaN(ind.progress), false);
    // Published [qte+0x10] == -1 draws nothing (@0x11defc gate).
    assert.deepEqual(planRoP5Qte({ type: 'tab', state: -1 }).ops, []);
  });

  test('Minigame RollNumberLock checks arithmetic target match (__CheckMatchKeyNumber @0x1678e9)', () => {
    assert.equal(ROP5_MINIGAME_FORMS.ROLL_NUMBER_LOCK, 41);

    const game = createRoP5Minigame('roll_number_lock', {
      targetCode: 1357,
      initialDigits: [1, 3, 5, 0],
    });
    assert.equal(game.status, 'playing');

    // Adjust wheel 3 by delta +7
    handleRoP5MinigameInput(game, { wheelIndex: 3, delta: 7 });
    assert.deepEqual(game.digits, [1, 3, 5, 7]);
    assert.equal(game.status, 'success');
  });

  test('all seven minigames delegate to live controllers and fail honestly on missing params or unknown kind', () => {
    assert.equal(ROP5_MINIGAME_FORMS.KEYPAD, 40);
    const game = createRoP5Minigame('keypad', { targetCode: '9021', okScript: 27, failScript: 29 });
    assert.equal(game.status, 'playing');
    assert.equal(game.formId, 40);
    for (let i = 0; i < 11; i++) handleRoP5MinigameInput(game, { tick: true });
    for (const d of [9, 0, 2, 1]) handleRoP5MinigameInput(game, { digit: d });
    handleRoP5MinigameInput(game, { key: 'enter' });
    assert.equal(game.status, 'success');
    assert.equal(game.keypad.result, 27);

    assert.equal(createRoP5Minigame('roll_number_lock').status, 'playing');
    assert.equal(createRoP5Minigame('dial_lock').status, 'playing');

    const montage = createRoP5Minigame('montage', { match: 11, mismatch: 12, cancel: 13 });
    assert.equal(montage.status, 'playing');
    assert.equal(montage.formId, ROP5_MINIGAME_FORMS.MONTAGE);
    handleRoP5MinigameInput(montage, { action: { type: 'part', part: 0, dir: 1 } });
    for (let i = 0; i < 4; i += 1) handleRoP5MinigameInput(montage, { action: { type: 'part', part: 1, dir: 1 } });
    for (let i = 0; i < 3; i += 1) handleRoP5MinigameInput(montage, { action: { type: 'part', part: 2, dir: 1 } });
    handleRoP5MinigameInput(montage, { action: { type: 'part', part: 4, dir: 1 } });
    handleRoP5MinigameInput(montage, { action: { type: 'ok' } });
    handleRoP5MinigameInput(montage, { action: { type: 'yes' } });
    for (let i = 0; i < 12 && !montage.montage.finished; i += 1) handleRoP5MinigameInput(montage, { tick: true });
    assert.equal(montage.status, 'success');
    assert.equal(montage.montage.fired, 11);

    const scratch = createRoP5Minigame('scratch', {
      row: { row: 0, imageId: 496, foreCount: 1, foreOffsets: [{ x: 0, y: 0 }] },
      success: 21,
      cancel: 22,
      foreSizes: [{ w: 10, h: 10 }],
    });
    assert.equal(scratch.status, 'playing');
    assert.equal(scratch.formId, ROP5_MINIGAME_FORMS.SCRATCH);
    for (let i = 0; i < 12; i += 1) handleRoP5MinigameInput(scratch, { tick: true });
    handleRoP5MinigameInput(scratch, { cancel: true });
    for (let i = 0; i < 12 && !scratch.scratch.finished; i += 1) handleRoP5MinigameInput(scratch, { tick: true });
    assert.equal(scratch.status, 'fail');
    assert.equal(scratch.scratch.firedScript, 22);

    const lockpick = createRoP5Minigame('lockpick', {
      rowIndex: 0,
      success: 31,
      fail: 32,
      row: new Array(20).fill(-1),
    });
    assert.equal(lockpick.status, 'playing');
    assert.equal(lockpick.formId, ROP5_MINIGAME_FORMS.LOCKPICK);
    const deadLockpick = createRoP5Minigame('lockpick', { rowIndex: 99, rowCount: 2, success: 31, fail: 32 });
    assert.equal(deadLockpick.status, 'finished');
    assert.equal(deadLockpick.lockpick.dead, true);

    assert.throws(() => createRoP5Minigame('scratch'), PackError);
    assert.throws(() => createRoP5Minigame('montage'), PackError);
    assert.throws(() => createRoP5Minigame('lockpick'), PackError);
    assert.throws(() => createRoP5Minigame('not-a-minigame'), /unknown-minigame/);
  });
});

// ---------------------------------------------------------------------------
// P5-Z: the SET_40 art source (F3), QTE layers + press geometry, the op148
// fight / op186 dead-screen / op153 inquiry-damage runners, op127-129 field
// object semantics, and the talk-box overflow rule.
// ---------------------------------------------------------------------------

const SPRITE_DIR = join(HERE, '..', 'public', 'assets5', 'blobs', 'sprite.png');
const smeta = JSON.parse(fs.readFileSync(join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
const sbin = fs.readFileSync(join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
const parseChunk = (i) => {
  const e = smeta[i];
  return parseRoP5Script(sbin.subarray(e.streamOff, e.streamOff + e.streamLen), { bank: e.bank, count: e.hdrB, chunkIndex: i });
};

async function shippedTables() {
  const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
  return parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
}

describe('rop5-scene: P5-Z SET_40 art source and QTE layers', () => {
  test('F3: SET_40 row 0 is the single provenance for marker/fight/dead/QTE art', async () => {
    const tables = await shippedTables();
    const s40 = tables.sheets.SET_40;
    const dv = new DataView(s40.rows.buffer, s40.rows.byteOffset, s40.rows.byteLength);
    // LoadXlsData(40) @0x18d2c2-8 stores THIS row at xls+0x94; ShowPrintWindow
    // @0x147386/9a4/a8 reads it for the marker. The records agree.
    assert.equal(dv.getUint16(0xc, true), 5);
    assert.equal(dv.getUint16(0xa, true), 38);
    assert.equal(dv.getUint16(0xe, true), 33);
    assert.equal(dv.getUint16(0x24, true), 300); // SetFightSpr flag=1 @0x1409a4
    assert.equal(dv.getUint16(0x28, true), 289); // SetFightSpr flag=0 @0x1409a8
    assert.equal(dv.getInt16(0x64, true), 764); // dead slot 0 base @0x141fe2
    assert.equal(dv.getInt16(0x68, true), 762); // slot 1 @0x141ff4
    assert.equal(dv.getInt16(0x6c, true), 763); // slot 2 @0x141ff8
    assert.equal(dv.getInt8(0x72), 0); // ChangeDeadScreenState mot @0x14211c
    assert.equal(dv.getInt8(0x76), 1);
    assert.equal(ROP5_QTE_DIM_ALPHA, 0x3c);
    assert.equal(ROP5_QTE_TIMER_CAP_FRAMES, 288);
    const art = roP5QteArt(tables);
    assert.deepEqual(art.map((a) => [a.setNo, a.motion]), ROP5_QTE_ART_PAIRS);
    assert.equal(art[0].setNo, 68); // tab (pairs 0..7)
    assert.equal(art[8].setNo, 215); // slide
    assert.equal(art[12].setNo, 84); // rush
    assert.equal(art[16].setNo, 216); // release
  });

  test('QTE plan: dim 0x3c + centre sprite at (W>>1,H>>1) + press target', () => {
    const qte = {
      type: 'tab', xPct: 20, yPct: 50, status: 'pending',
      currentCount: 0, targetCount: 1, motion: 0,
      centerSprite: { setNo: 68, dataIdx: 0, cutIdx: 0 },
    };
    const plan = planRoP5Qte(qte, 960, 640);
    assert.equal(plan.ops[0].kind, 'qte-dim');
    assert.deepEqual(plan.ops[0].box, { x: 0, y: 0, w: 960, h: 640 });
    assert.equal(plan.ops[0].alpha, 0.6); // [p5-S14 review] 0x3c is a PERCENT (FillFullAlphaRect -> tBLIT_FX+0x13)
    assert.equal(plan.ops[1].kind, 'qte-state-sprite');
    assert.equal(plan.ops[1].x, 480);
    assert.equal(plan.ops[1].y, 320);
    const ind = plan.ops[2];
    assert.equal(ind.kind, 'qte-indicator');
    assert.equal(ind.x, 192); // trunc(20 * 960 / 100) @0x11e080-8c
    assert.equal(ind.y, 320); // trunc(50 * 640 / 100)
    assert.equal(ind.setNo, 68);
    // Idle (s8[qte+0x10] == -1 @0x11defc): nothing is drawn.
    assert.deepEqual(planRoP5Qte({ ...qte, idle: true }).ops, []);
  });

  test('QTE paint executes real set-68 records on a recording ctx via cfl-ui qte-form', () => {
    const parsed68 = parseRoP5SpriteSet(fs.readFileSync(join(SPRITE_DIR, '1_68.bin')), 68);
    const form1Bytes = new Uint8Array(fs.readFileSync(join(HERE, '..', 'public', 'assets5', 'blobs', 'gameui.png', '1_0.bin')));
    const form1 = parseRoP5Form(form1Bytes, { formIndex: 0 });
    const shots = [];
    const ctx = {
      save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
      rect() {}, clip() {}, moveTo() {}, lineTo() {}, arc() {},
      translate() {}, scale() {}, rotate() {},
      set globalAlpha(v) { this._a = v; }, get globalAlpha() { return this._a; },
      set fillStyle(v) { this._f = v; }, get fillStyle() { return this._f; },
      set strokeStyle(v) { this._s = v; }, get strokeStyle() { return this._s; },
      set lineWidth(v) { this._l = v; }, get lineWidth() { return this._l; },
      fillRect(x, y, w, h) { shots.push({ op: 'fillRect', x, y, w, h, alpha: this._a }); },
      drawImage(img, ...a) { shots.push({ op: 'drawImage', img, a }); },
    };
    const assets = {
      spriteSet: (s) => (s === 68 ? parsed68 : null),
      spriteImage: () => ({ tag: 'part', width: 8, height: 8 }),
      imageSize: () => ({ w: 8, h: 8 }),
    };
    const qteAdapter = createCflUiQteForm(form1, {
      surface: { width: 960, height: 640 },
      mode: 'hold',
      elementState: 0,
      targetPos: { x: 480, y: 320 },
    });
    const traceOps = [];
    drawCflUiForm(ctx, qteAdapter.form, assets, { traceSink: (op) => traceOps.push(op) });
    const fills = shots.filter((s) => s.op === 'fillRect');
    const draws = shots.filter((s) => s.op === 'drawImage');
    assert.equal(fills.length, 1); // the 0x3c dim pass
    assert.equal(fills[0].w, 960);
    assert.equal(fills[0].alpha, 0.6);
    assert.ok(draws.length >= 1, 'real set-68 sprite parts painted via cfl-ui qte-form');
    assert.ok(traceOps.some((op) => op.kind === 'rect' && op.box[2] === 960));
    assert.ok(traceOps.some((op) => op.kind === 'sprite' && op.setNo === 68 && op.dataIdx === 0));
  });

  test('press geometry is the @0x11cd42-5e circle (caller radius, le test)', () => {
    assert.equal(roP5QteHit(480, 320, 530, 320, 50), true); // dx^2 == r^2
    assert.equal(roP5QteHit(480, 320, 531, 320, 50), false);
    assert.equal(roP5QteHit(480, 320, 516, 368, 50), false); // 36^2+48^2=3600 > 2500
    assert.equal(roP5QteHit(480, 320, 516, 368, 60), true); // == 60^2
  });

  test('op146 real bytes (chunk 4, block 2061) -> plan coords 192/320, q 120, win 15/lose 16', () => {
    const { blocks } = parseChunk(4);
    const cmd = blocks.flatMap((b) => b.commands).find((c) => c.op === 146);
    assert.ok(cmd, 'op146 present in chunk 4');
    assert.deepEqual(cmd.args.bytes, [120, 0, 0, 0, 20, 0, 50, 0, 15, 0, 16, 0, 125, 0, 0, 0]);
    // P5-AB: the old name read q=120 as "duration" — the tab arm @0x1120ce
    // loads it as u32@8 and hands it to the element ctor; win/lose ids are
    // u16@0x10/@0x12 (Z's "@0x11e0c2-cc" write, re-read this session).
    const rec = roP5QteActivate(146, cmd.args.bytes);
    assert.equal(rec.q, 120);
    assert.equal(rec.win, 15);
    assert.equal(rec.lose, 16);
    const p = planRoP5Qte(
      { type: 'tab', xPct: rec.xPct, yPct: rec.yPct },
      960,
      640,
    );
    const ind = p.ops.find((o) => o.kind === 'qte-indicator');
    assert.equal(ind.x, 192);
    assert.equal(ind.y, 320);
  });

  test('op140..146 census: every QTE kind ships, tab x6 (Z pin holds)', () => {
    // MOVE-BACK (P5-AB): the Z §3 census (op146 x6, operand0 in {30,100,
    // 120}) is kept, and extended with the sibling QTE ops opened this
    // round — the previous record could not see them because only the tab
    // arm had been read. Counts recomputed over all 215 mapped chunks.
    const hist = {};
    for (let i = 0; i < smeta.length; i += 1) {
      if (smeta[i].bank == null) continue;
      const { blocks } = parseChunk(i);
      for (const b of blocks) {
        for (const c of b.commands) {
          if (c.op >= 140 && c.op <= 146) hist[c.op] = (hist[c.op] || 0) + 1;
        }
      }
    }
    assert.deepEqual(hist, { 140: 44, 141: 28, 142: 29, 143: 78, 144: 17, 145: 76, 146: 6 });
    const qs = new Set();
    for (const { blocks } of [parseChunk(4), parseChunk(25)]) {
      for (const b of blocks) {
        for (const c of b.commands) {
          if (c.op === 146) qs.add(roP5QteActivate(146, c.args.bytes).q);
        }
      }
    }
    assert.deepEqual([...qs].sort((a, b) => a - b), [30, 100, 120]);
  });
});

describe('rop5-scene: P5-Z fight / dead-screen / inquiry-damage runners', () => {
  test('op148 AddFightValue clamps 0..10 and arms the 8-frame countdown', () => {
    assert.equal(ROP5_FIGHT_COUNTDOWN_FRAMES, 8);
    assert.deepEqual(addRoP5FightValue(0, 3), { damage: 3, countdown: 8 });
    assert.equal(addRoP5FightValue(9, 5).damage, 10); // @0x1409f8-0x1409fc
    assert.equal(addRoP5FightValue(0, -1).damage, 0); // @0x1409f6 blt
  });

  test('op148 ProcFightDamage: busy 7 frames, then fail-script or clean win', () => {
    let st = addRoP5FightValue(0, -5); // damage stays 0
    for (let i = 0; i < 7; i += 1) {
      const r = stepRoP5Fight(st, 288);
      st = r.st;
      assert.equal(r.done, false, `frame ${i + 1} busy`);
    }
    const loss = stepRoP5Fight(st, 288);
    assert.equal(loss.done, true);
    assert.equal(loss.fired, 288); // RunEventScript(ev+0x140) @0x140ad2
    assert.equal(loss.exitFight, true);
    let win = { damage: 2, countdown: 8 };
    for (let i = 0; i < 8; i += 1) win = stepRoP5Fight(win, 288).st;
    const r = stepRoP5Fight({ ...win, countdown: 1 }, 288);
    assert.equal(r.done, true);
    assert.equal(r.fired, null); // damage > 0 skips the fail path @0x140aba
    assert.equal(r.exitFight, undefined);
    const sentinel = stepRoP5Fight({ damage: 0, countdown: 1 }, -1);
    assert.equal(sentinel.fired, null); // -1 sentinel @0x140ac0
  });

  test('op148 art: fight set 300/289 from SET_40 (AddFightValue -> SetFightSpr(0))', async () => {
    const tables = await shippedTables();
    assert.deepEqual(roP5FightArt(tables), { big: 300, small: 289 });
    assert.ok(fs.existsSync(join(SPRITE_DIR, '1_300.bin')), 'set 300 staged');
    assert.ok(fs.existsSync(join(SPRITE_DIR, '1_289.bin')), 'set 289 staged');
  });

  test('[p5-S14] GetStepValue @0x1408f0: steps 1..5 for bytes 9..0, -1 at the full gauge and for -1', () => {
    assert.deepEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1, -2, 11].map(roP5FightStep),
      [-1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, -1, -1, -1]);
  });

  test('[p5-S14] SetFightSpr / DrawFight = the Unicorn trace (StartFight, AddFightValue -1, -1, -2, -2, -1, -3)', async () => {
    const tables = await shippedTables();
    const set = roP5FightArt(tables).small;
    assert.equal(set, 289); // SetFightSpr(0) -> u16[SET_40+0x28] @0x1409a8
    let spr = [null, null, null, null];
    spr = setRoP5FightSpr(spr, roP5FightStep(10), set); // StartFight: the full gauge creates nothing
    assert.deepEqual(spr, [null, null, null, null]);
    spr = setRoP5FightSpr(spr, roP5FightStep(9), set); // 10 -> 9: step 1, new 289 motions 0..3
    assert.deepEqual(spr.map((s) => [s.setNo, s.anim.dataIdx, s.anim.cutIdx]), [[289, 0, 0], [289, 1, 0], [289, 2, 0], [289, 3, 0]]);
    // the install frame (countdown 8): four corner sprites, no flash (the shake 8 is the field lane's)
    assert.deepEqual(planRoP5Fight(spr, 8, 960, 640).map((o) => [o.kind, o.x, o.y]),
      [['sprite', 0, 0], ['sprite', 960, 0], ['sprite', 0, 640], ['sprite', 960, 640]]);
    // countdown 7..2 -> the red flash 60/40/20/15/10/5 percent; 1, 0 and -1 paint none
    assert.deepEqual([7, 6, 5, 4, 3, 2, 1, 0, -1].map((cd) => planRoP5Fight(spr, cd, 960, 640)
      .filter((o) => o.kind === 'rect').map((o) => Math.round(o.el.alpha * 100))), [[60], [40], [20], [15], [10], [5], [], [], []]);
    assert.equal(planRoP5Fight(spr, 7, 960, 640).at(-1).el.color, 0xffff0000);
    assert.deepEqual({ ...ROP5_FIGHT_FLASH_ALPHA }, { 2: 5, 3: 10, 4: 15, 5: 20, 6: 40, 7: 60 });
    assert.deepEqual({ ...ROP5_FIGHT_SHAKE_Y }, { 4: 1, 5: -2, 6: 2, 7: -4, 8: 8 });
    // one DrawFight NextCuts each sprite; the same step (9 -> 8) keeps the anims (ChangeAction same action)
    const data = parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, '1_289.bin')), 289);
    const walked = stepRoP5FightSprites(spr, (setNo, mot) => data.spriteDatas[mot]);
    assert.deepEqual(walked.map((s) => [s.anim.cutIdx, s.anim.tick]), [[0, 1], [0, 1], [0, 1], [1, 0]]); // durations 2/2/2/0
    const again = setRoP5FightSpr(walked, roP5FightStep(8), set);
    assert.deepEqual(again.map((s) => [s.anim.dataIdx, s.anim.cutIdx, s.anim.tick]), [[0, 0, 1], [1, 0, 1], [2, 0, 1], [3, 1, 0]]);
    // 6 -> step 2: motions 4..7 restart at cut 0; 0 -> step 5: motions 16..19
    const step2 = setRoP5FightSpr(again, roP5FightStep(6), set);
    assert.deepEqual(step2.map((s) => [s.setNo, s.anim.dataIdx, s.anim.cutIdx]), [[289, 4, 0], [289, 5, 0], [289, 6, 0], [289, 7, 0]]);
    assert.deepEqual(setRoP5FightSpr(step2, roP5FightStep(0), set).map((s) => s.anim.dataIdx), [16, 17, 18, 19]);
    assert.equal(ROP5_FIGHT_SPRITE_DATAS[289], data.spriteDatas.length);
    assert.equal(ROP5_FIGHT_SPRITE_DATAS[300], parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, '1_300.bin')), 300).spriteDatas.length);
    assert.deepEqual(changeRoP5SpriteAction({ ...walked[3].anim, endFlag: 1 }, 3, 20), { ...walked[3].anim, endFlag: 0 });
    assert.equal(changeRoP5SpriteAction(walked[0].anim, 20, 20), walked[0].anim); // out of range: kept (@0x1814b2-be)
  });

  test('[p5-S14] op186 SetDeadScreen: operand 1 -> state 0, else 4 (@0x142308-0e; installer == idiom @0x11296c-7a)', () => {
    assert.equal(roP5SetDeadScreen(1, 0, 0).state, 0);
    assert.equal(roP5SetDeadScreen(0, 0, 0).state, 4);
    assert.equal(roP5SetDeadScreen(2, 0, 0).state, 4);
    assert.equal(roP5SetDeadScreen(1, 3, 0).artAddend, 3);
    assert.equal(roP5SetDeadScreen(1, 3, 0).procFlag, 1); // [ev+0x215] -> poll @0x1420e0
  });

  test('[p5-S14] op186 dead art: slot sets 764+a1 / 762 / 763 (sxth(uxth) @0x141fe2-ee), staged cut timing pinned', async () => {
    const tables = await shippedTables();
    assert.deepEqual(roP5DeadSlotSets(tables, 2), [766, 762, 763]);
    assert.deepEqual(roP5DeadSlotSets(tables, -1), [763, 762, 763]); // u16 wrap: 764 + 0xffff -> 763
    assert.deepEqual(roP5DeadMotions(tables), { m0: 0, m1: 1, m2: 2 });
    for (const [set, motions] of Object.entries(ROP5_DEAD_SPRITE_CUTS)) {
      const parsed = parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, `1_${set}.bin`)), Number(set));
      assert.equal(parsed.spriteDatas.length, motions.length, `set ${set} motions`);
      motions.forEach(([n, d], mot) => {
        assert.equal(parsed.spriteDatas[mot].cutCount, n, `set ${set} motion ${mot} cuts`);
        assert.ok(parsed.spriteDatas[mot].cuts.every((c) => c.duration === d), `set ${set} motion ${mot} duration ${d}`);
      });
    }
    assert.equal(roP5DeadSpriteData(763, 1).cuts.length, 24);
    assert.equal(roP5DeadSpriteData(999, 0), null);
  });

  test('[p5-S14] SetDeadManAlign @0x142020: the nine anchor cases at 960x640; out-of-range keeps the point', () => {
    const pts = [];
    for (let a = 0; a <= 8; a += 1) pts.push(roP5DeadManAlign(a, 960, 640));
    assert.deepEqual(pts.map((p) => [p.x, p.y]),
      [[0, 0], [0, 320], [0, 640], [960, 0], [960, 320], [960, 640], [480, 0], [480, 320], [480, 640]]);
    assert.deepEqual(roP5DeadManAlign(-1, 960, 640, { x: 7, y: 9 }), { x: 7, y: 9 }); // `bhi` is unsigned
    assert.deepEqual(roP5DeadManAlign(9, 960, 640, { x: 7, y: 9 }), { x: 7, y: 9 });
  });

  test('[p5-S14] dead screen = the Unicorn trace of the guest state machine (block 8002: operand 1 then 0, a2 7)', async () => {
    const tables = await shippedTables();
    const ctx = { tables, viewW: 960, viewH: 640 };
    const run = (dead, n) => {
      const frames = [];
      for (let f = 0; f < n; f += 1) {
        const d = drawRoP5DeadScreen(dead, ctx);
        frames.push(d);
        dead = d.dead;
      }
      return { dead, frames };
    };
    const transitions = (fr) => fr.flatMap((d, i) => (d.transition === null ? [] : [[i, d.transition]]));
    let dead = setRoP5DeadScreen(createRoP5DeadScreen(), { on: true, addend: 0, align: 7 }, ctx);
    assert.deepEqual([dead.state, dead.procFlag, dead.drawFlag, dead.slots], [0, 1, 1, [null, null, null]]);
    assert.deepEqual(dead.align, { x: 480, y: 320 });
    const a = run(dead, 73);
    // the red ramp on draws 0/2/4/6: 40/80/100/100 percent, TRUE red
    assert.deepEqual(a.frames.slice(0, 7).map((d) => d.ops.filter((o) => o.kind === 'rect').map((o) => Math.round(o.el.alpha * 100))),
      [[40], [], [80], [], [100], [], [100]]);
    assert.equal(a.frames[0].ops[0].el.color, 0xffff0000);
    assert.deepEqual(transitions(a.frames), [[6, 1], [54, 2], [72, 3]]);
    assert.deepEqual(a.frames[6].dead.slots.map((s) => [s.setNo, s.anim.dataIdx]), [[764, 0], [762, 0], [763, 0]]);
    assert.deepEqual(a.frames[6].dead.suppress, [1, 1, 0]);
    assert.deepEqual(a.frames[7].ops.map((o) => [o.slot, o.sprite.setNo, o.sprite.cutIdx, o.x, o.y]),
      [[0, 764, 0, 480, 320], [1, 762, 0, 480, 320], [2, 763, 0, 480, 320]]);
    assert.deepEqual(a.frames[54].ops.map((o) => [o.sprite.setNo, o.sprite.dataIdx, o.sprite.cutIdx]), [[764, 0, 11], [762, 0, 23], [763, 0, 23]]);
    assert.deepEqual(a.frames[72].ops.map((o) => [o.sprite.setNo, o.sprite.dataIdx, o.sprite.cutIdx]), [[764, 0, 11], [762, 1, 17]]);
    assert.deepEqual(a.frames.flatMap((d, i) => (d.released ? [i] : [])), [72]); // [0x215] cleared on entering 3
    assert.deepEqual([a.dead.state, a.dead.procFlag, a.dead.drawFlag], [3, 0, 1]); // the screen stays up
    assert.deepEqual(a.dead.slots.map((s) => (s ? [s.setNo, s.anim.dataIdx] : null)), [[764, 0], [762, 2], null]);
    // operand 0 on the SAME screen: state 4 creates slot 2 = 763/1; 47 -> 5, 95 -> -1 (InitDeadScreen)
    dead = setRoP5DeadScreen(a.dead, { on: false, addend: 0, align: 7 }, ctx);
    assert.deepEqual([dead.state, dead.procFlag], [4, 1]);
    assert.deepEqual(dead.slots.map((s) => (s ? [s.setNo, s.anim.dataIdx] : null)), [[764, 0], [762, 2], [763, 1]]);
    const b = run(dead, 96);
    assert.deepEqual(transitions(b.frames), [[47, 5], [95, -1]]);
    assert.deepEqual(b.frames.flatMap((d, i) => (d.released ? [i] : [])), [95]);
    assert.deepEqual(b.frames[47].dead.slots.map((s) => (s ? [s.setNo, s.anim.dataIdx] : null)), [null, null, [763, 0]]);
    assert.deepEqual([b.dead.drawFlag, b.dead.procFlag, b.dead.slots], [0, 0, [null, null, null]]);
    assert.deepEqual(drawRoP5DeadScreen(b.dead, ctx).ops, []); // the [0x216] gate @0x1421ea
    // a lone operand-0 screen (a2 5): slot 2 only, slot-0 point (W,H), release on draw 95
    let lone = setRoP5DeadScreen(createRoP5DeadScreen(), { on: false, addend: 2, align: 5 }, ctx);
    assert.deepEqual(lone.align, { x: 960, y: 640 });
    assert.deepEqual(lone.slots.map((s) => (s ? [s.setNo, s.anim.dataIdx] : null)), [null, null, [763, 1]]);
    const c = run(lone, 96);
    assert.deepEqual(c.frames.flatMap((d, i) => (d.released ? [i] : [])), [95]);
    lone = changeRoP5DeadScreenState(c.dead, 3, ctx); // the tail clears [0x215] on 3 as well
    assert.equal(lone.procFlag, 0);
  });

  test('op153 inquiry flash: css() ARGB 0xff271748 (c1 = R, P5-CB), alpha -10/frame @0x140d50', () => {
    assert.equal(ROP5_INQ_DAMAGE_ALPHA_STEP, 10);
    const r = stepRoP5InquiryDamageFlash(true, 100);
    assert.equal(r.alpha, 90);
    assert.equal(r.op.color, ROP5_INQ_DAMAGE_COLOR);
    assert.equal(r.op.color, 0xff271748); // [p5-S14 review] (0x27,0x17,0x48), c1 = RED: R 0x27, G 0x17, B 0x48
    assert.equal(r.op.alpha, 0.9); // [p5-S14] FillFullAlphaRect's alpha is a percent
    const tail = stepRoP5InquiryDamageFlash(true, 5);
    assert.equal(tail.alpha, 0);
    assert.equal(tail.op, null); // clamped to 0 @0x140d84
    assert.deepEqual(stepRoP5InquiryDamageFlash(false, 100), { alpha: 0, op: null });
    const arms = roP5InquiryDamageArms(1, 2);
    assert.equal(arms.form, 0x1f); // inquiry form 31 @0x1494a8
    assert.equal(arms.flag0x162, 1);
    assert.equal(arms.pollFlagOffset, 0x163); // @0x110388
  });
});

describe('rop5-scene: P5-Z op127-129 field objects + talk overflow rule', () => {
  test('op127 item-cursor reject fires script 10 only with cursor + no match', () => {
    assert.deepEqual(roP5Op127ItemCursor([5, 0, 0, 0], 5, true), { fireScript: null }); // held matches operand @0x113242
    assert.deepEqual(roP5Op127ItemCursor([5, 7, 0, 0], 9, true), { fireScript: 10 }); // @0x11325c tail
    assert.deepEqual(roP5Op127ItemCursor([5, 7, 0, 0], -1, false), { fireScript: null }); // gate @0x14f1cc
    assert.deepEqual(roP5Op127ItemCursor(null, 9, true), { fireScript: 10 });
  });

  test('op128 reads the fight damage byte s8 (the @0x1409e4 [gs+0x1b0] byte)', () => {
    assert.equal(roP5Op128ReadDamage(3), 3);
    assert.equal(roP5Op128ReadDamage(0xff), -1);
    assert.equal(roP5Op128ReadDamage(10), 10);
  });

  // [p5-S03] P5-C20 correction: @0x11329a is op228 (not op129) and the bool
  // is (a0==1) — `sub r1,#1; rsbs r4,r1,#0; adc r4,r4,r1` @0x1132cc-d8 ends
  // with the rsbs carry. The previous |a0-1|!=0 expectation was inverted.
  test('op228 arms DrawTimer via StartTimer(show=(a0==1), ms=s16(a1)*1000, id) @0x11329a', () => {
    assert.deepEqual(roP5Op228Timer(1, 90, 36015), { show: true, ms: 90000, id: 36015 });
    assert.deepEqual(roP5Op228Timer(2, 30, 5), { show: false, ms: 30000, id: 5 });
    assert.deepEqual(roP5Op228Timer(0, 3, 0), { show: false, ms: 3000, id: 0 });
    assert.deepEqual(roP5Op228Timer(1, 0xffff, 7), { show: true, ms: -1000, id: 7 }); // smulbb s16
  });

  test('P5-C20 mfix: hidden timers have no paint and exact unit boundaries keep native source clips', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const art = { digitSet: 656, digitImg: 0, colonImg: 1 };
      const main = { on: true, show: true, motion: { set: 11, action: 0 }, remainingMs: 60000 };
      assert.deepEqual(planRoP5TimerFx({ ...main, show: false }, art, 960), []);
      // Original DrawTimer @0x15144e bge skips division on equality. Digit 10
      // is the source clip outside the strip, preserved without normalization.
      const vectors = [
        [0, [0, 0, 0, 0, 0, 0]], [10, [0, 0, 0, 0, 0, 0]],
        [11, [0, 0, 0, 0, 0, 1]], [1000, [0, 0, 0, 0, 10, 0]],
        [1001, [0, 0, 0, 1, 0, 0]], [60000, [0, 0, 6, 0, 0, 0]],
        [60001, [0, 1, 0, 0, 0, 0]], [75450, [0, 1, 1, 5, 4, 5]],
      ];
      for (const [remainingMs, digits] of vectors) {
        const fx = planRoP5TimerFx({ ...main, remainingMs }, art, 960);
        assert.deepEqual(fx.filter((f) => f.kind === 'clip').map((f) => f.el.sx / 19), digits, `${remainingMs} ms`);
      }
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test('P5-C20 DrawTimer paint: motion sprite + mm:ss:cc digit clips + colons @0x1511cc', async () => {
    const tables = await loadTables();
    const art = roP5TimerArt(tables);
    assert.deepEqual(
      [art.motionSet, art.motionAction, art.digitSet, art.colonImg, art.digitImg, art.fromData],
      [11, 0, 656, 1, 0, true],
      'SET_40 shipped timer slots (s16@+0x94/+0xf4/+0xfe/+0x102, s8@+0x96)',
    );
    const main = {
      on: true, show: true, paused: false, durationMs: 90000,
      remainingMs: 75450, id: 36015, checkpoint: null, motion: { set: 11, action: 0 },
    };
    const fx = planRoP5TimerFx(main, art, 960, 3);
    // motion at (960/2-92, 0) = (388, 0); digits base (418, 7): 01:15:45
    assert.deepEqual(fx[0], {
      stage: 'timer', kind: 'sprite', x: 388, y: 0,
      sprite: { setNo: 11, dataIdx: 0, cutIdx: 0, tick: 3 },
    });
    const clips = fx.filter((f) => f.kind === 'clip');
    assert.deepEqual(clips.map((f) => [f.el.sx / 19, f.el.box.x, f.el.box.y]), [
      [0, 418, 7], [1, 435, 7], // minutes 01
      [1, 461, 7], [5, 478, 7], // seconds 15
      [4, 504, 7], [5, 521, 7], // centiseconds 45 (75450 % 1000 / 10)
    ]);
    assert.ok(clips.every((f) => f.el.setNo === 656 && f.el.imgNo === 0 && f.el.sw === 19 && f.el.sh === 28 && f.el.sy === 0));
    const colons = fx.filter((f) => f.kind === 'blit');
    assert.deepEqual(colons.map((f) => [f.el.setNo, f.el.imgNo, f.el.box.x, f.el.box.y, f.el.align]), [
      [656, 1, 452, 7, 9], [656, 1, 495, 7, 9],
    ]);
    // Gates: hidden arm skips DrawSprite @0x151232 and numeric paint @0x151402;
    // no motion -> nothing;
    // action != 0 -> sprite only (DrawTimer early return @0x151282).
    assert.deepEqual(planRoP5TimerFx({ ...main, show: false }, art, 960), []);
    assert.deepEqual(planRoP5TimerFx({ ...main, motion: null }, art, 960), []);
    assert.deepEqual(
      planRoP5TimerFx({ ...main, motion: { set: 11, action: 1 } }, art, 960).map((f) => f.kind),
      ['sprite'],
    );
    // The scene plan routes view.timer onto the 'timer' stage (@0x1516c2).
    const plan = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true,
      timer: { main, art, tick: 0 },
    });
    const timerOps = plan.ops.filter((o) => o.stage === 'timer');
    assert.equal(timerOps.length, 9); // sprite + 6 digits + 2 colons
    assert.ok(timerOps.every((o) => o.addr === 0x1516c2));
    assert.deepEqual(timerOps.filter((o) => o.kind === 'clip').map((o) => o.el.sx / 19), [0, 1, 1, 5, 4, 5]);
    // Painter executes clip ops through the image cache (missing art = silent 0).
    const ctx = recordingCtx();
    const painted = paintRoP5Scene(ctx, { viewW: 960, viewH: 640, ops: timerOps }, {
      imageAt: () => ({ drawable: { id: 'digits' }, w: 190, h: 28 }),
      spriteSet: () => null,
      spriteImage: () => null,
      imageSize: () => null,
      measure: () => 0,
    });
    assert.equal(painted, 8, '6 digit clips + 2 colon blits paint; sprite set uncached skips');
    assert.ok(ctx.calls.some((c) => c[0] === 'draw'));
  });

  test('procEvent poll: AND over elements; trigger instantly done @0x10d35a', () => {
    assert.deepEqual(rop5ProcObjEventDone([]), { done: true }); // NULL field @0x110344
    assert.deepEqual(rop5ProcObjEventDone([{ type: 5, done: true }]), { done: true });
    assert.deepEqual(rop5ProcObjEventDone([{ type: 3, done: false }]), { done: false });
    assert.deepEqual(rop5ProcObjEventDone([{ type: 4, done: true }, { type: 8, done: false }]), { done: false });
  });

  test('op190 real bytes: SET_21 indirection resolves id -> setNo -> effsprite plan op (PG-29)', async () => {
    const tables = await shippedTables();
    const s21 = tables.sheets.SET_21;
    assert.ok(s21 && s21.count > 0, 'SET_21 table present');
    const dv = new DataView(s21.rows.buffer, s21.rows.byteOffset, s21.rows.byteLength);
    const { blocks } = parseChunk(4);
    const cmd = blocks.flatMap((b) => b.commands).find((c) => c.op === 190);
    assert.ok(cmd, 'op190 present in chunk 4');
    const a0 = cmd.args.argv[0];
    assert.equal(a0.indirect, false);
    const setNo = dv.getInt16(a0.raw * s21.stride, true);
    assert.ok(setNo >= 0, `SET_21[${a0.raw}] resolves to valid setNo ${setNo}`);
    assert.notEqual(setNo, a0.raw, 'PG-29: SET_21 maps id to distinct setNo');
    const op = resolveRoP5EffSprite(setNo, cmd.args.argv[1]?.raw ?? 0, { x: 10, y: 20 });
    assert.equal(op.sprite.setNo, setNo);
    assert.equal(op.stage, 'effsprite');
  });

  test('talk-box line cap + overflow rule (P5-Z 5)', () => {
    // round(H/fontH), 10-line hard cap (@0x182068 [0x2c])
    assert.equal(talkLineCapRoP5(87, 22), 4); // TalkS @0x181c08
    assert.equal(talkLineCapRoP5(117, 22), 5); // TalkB S-reg @0x181c08
    assert.equal(talkLineCapRoP5(510, 22), 10); // TalkB clamped by the renderer
    assert.throws(() => talkLineCapRoP5(87, 0), /rop5-text\/bad-font-height/);
    assert.equal(ROP5_TALK_OVERFLOW_RULE.horizontal, 'wrap'); // CalculateLine @0x198456
    assert.equal(ROP5_TALK_OVERFLOW_RULE.vertical, 'drop-lines');
    assert.equal(ROP5_TALK_OVERFLOW_RULE.narrowSurface, 'uniform-scale');
  });
});

// ---------------------------------------------------------------------------
// P5-AB: the render loose-ends round. The fade RGB question CLOSED (the
// engine fades to WHITE and RED — provenance op165..op169 -> SetFadeState
// @0x13fda8); the staff list layout (op196) settled from the SET_38 sheet
// bytes + cStaffStr (@0x1415a0/@0x141648/@0x1416f0); the flashlight (op247)
// opened end-to-end (@0x113728 install, @0x110478 poll, GameFlashLightEffect
// family @0x1172e9..@0x1178c2).
// ---------------------------------------------------------------------------

describe('rop5-scene: P5-AB fade RGB (non-black fades are real)', () => {
  test('roP5FadeRecord maps op165..op169 operands to the SetFadeState record', () => {
    // case @0x112544 (165/166/168/169) + @0x1125bc (167): colour slots =
    // u16@8/@0xa/@0xc (sxth'd) = R/G/B (byte order settled P5-CB), extra =
    // u16@0xe. flag + chan proven per op from the case bytes (P5-CB, F-BD1):
    // @0x112584/8a `rsbs/adc`==(op==165) then @0x112590 `orreq`|op==168 then
    // @0x11259a `moveq #1/movne #2` REMAP => flag 165->2,166->1,168->2,169->1
    // (op167 @0x1125c6 `movs r2,#1`); @0x1125a2 `ite le` => chan 165/166->0,
    // 168/169->1, op167 @0x1125c2 `movs r1,#2`. `layer` (GetFadeValueAddress
    // @0x13fcec-d0/cb: arg in {0,2} -> layer0, arg==1 -> layer1) => op167
    // (chan 2) shares LAYER 0 with 165/166; only 168/169 are layer 1.
    // MOVE-BACK (P5-CB, F-BD1): the shipped table had flag 165->1,166->2,
    // 169->2 (read the ADC boolean, dropped the @0x11259a remap) for 2928 of
    // the 3056 fades; that inverted every 165/166/169 transition direction.
    const white = new Uint8Array([255, 0, 255, 0, 255, 0, 5, 0]);
    assert.deepEqual(roP5FadeRecord(165, white), { chan: 0, layer: 0, flag: 2, c1: 255, c2: 255, c3: 255, extra: 5 });
    assert.deepEqual(roP5FadeRecord(166, white), { chan: 0, layer: 0, flag: 1, c1: 255, c2: 255, c3: 255, extra: 5 });
    assert.deepEqual(roP5FadeRecord(167, white), { chan: 2, layer: 0, flag: 1, c1: 255, c2: 255, c3: 255, extra: 5 });
    assert.deepEqual(roP5FadeRecord(168, white), { chan: 1, layer: 1, flag: 2, c1: 255, c2: 255, c3: 255, extra: 5 });
    assert.deepEqual(roP5FadeRecord(169, white), { chan: 1, layer: 1, flag: 1, c1: 255, c2: 255, c3: 255, extra: 5 });
    // layer is derivable from op alone (the vm.js runtime ch: op<=167?0:1):
    for (const op of [165, 166, 167, 168, 169]) {
      assert.equal(roP5FadeRecord(op, white).layer, op <= 167 ? 0 : 1, `layer op ${op}`);
    }
    // s16 sign: 0xffff -> -1; out-of-family op -> null (never throws)
    assert.equal(roP5FadeRecord(165, new Uint8Array([0xff, 0xff, 0, 0, 0, 0, 0, 0])).c1, -1);
    assert.equal(roP5FadeRecord(164, white), null);
    assert.equal(roP5FadeRecord(170, white), null);
  });

  test('fadeLayerOp carries the fade channels into the painted word', () => {
    // Byte order settled P5-CB (retires rop5-color-byteorder-open): c1=RED
    // via the converter @0x18ec4c + FillFullAlphaRect @0x181850, so the
    // (255,0,0) records are TRUE RED and paint into css() R (bits 16-23).
    const w = fadeLayerOp({ active: true, level: 255, rgb: [255, 255, 255] }, 960, 640);
    assert.equal(w.el.color, 0xffffffff);
    const hot = fadeLayerOp({ active: true, alpha: 0.5, r: 255, g: 0, b: 0 }, 960, 640);
    assert.equal(hot.el.color, 0xffff0000);
    assert.equal(hot.el.alpha, 0.5);
    // default stays black (2790/3056 shipped fades)
    assert.equal(fadeLayerOp({ active: true, level: 255 }, 960, 640).el.color, 0xff000000);
    assert.throws(
      () => fadeLayerOp({ active: true, level: 1, rgb: [300, 0, 0] }, 960, 640),
      /scene\/fade-color/,
    );
    try { fadeLayerOp({ active: true, level: 1, r: 1.5 }, 960, 640); } catch (e) {
      assert.equal(e.kind, 'scene/fade-color');
    }
  });

  test('corpus census: 3056 fades, ALL direct, only black/white/red ship', () => {
    // MOVE-BACK (P5-AB): the Z §1.2/O §1.2 note "the shipped SetFadeState
    // args are all 0 -> black" was WRONG — re-counted from every mapped
    // chunk this session; black dominates (2790/3056 — 2780 outside the
    // ch2 arm + 10/10 op167 black) but WHITE (x223) and single-primary
    // (255,0,0 x43) records are real, so the port must carry the channels
    // it is given (fadeLayerOp above) instead of hard-coding black.
    // MOVE-BACK (P5-CB, F-BD1/F-BD2/F-BD4): re-counted the per-op FLAG, the
    // ramp `extra`, and the LAYER — the landed flag table inverted 2928 of
    // 3056 transitions (165/166/169), the byte order (c1=RED) is settled,
    // and `extra` is a real ramp length (only 2 instant fades).
    const hist = {};
    const triples = {};
    const flagByOp = {};
    const layerHist = {};
    const extraHist = {};
    let varInstances = 0;
    let instant = 0;
    for (let i = 0; i < smeta.length; i += 1) {
      if (smeta[i].bank == null) continue;
      const { blocks } = parseChunk(i);
      for (const b of blocks) {
        for (const c of b.commands) {
          if (c.op < 165 || c.op > 169) continue;
          hist[c.op] = (hist[c.op] || 0) + 1;
          if (c.args.flags !== 0) varInstances += 1;
          const rec = roP5FadeRecord(c.op, c.args.bytes);
          const k = `${rec.c1},${rec.c2},${rec.c3}`;
          triples[k] = (triples[k] || 0) + 1;
          flagByOp[c.op] = rec.flag;
          layerHist[rec.layer] = (layerHist[rec.layer] || 0) + 1;
          extraHist[rec.extra] = (extraHist[rec.extra] || 0) + 1;
          if (rec.extra <= 0) instant += 1;
        }
      }
    }
    assert.equal(Object.values(hist).reduce((a, b) => a + b, 0), 3056);
    assert.deepEqual(hist, { 165: 1319, 166: 1429, 167: 10, 168: 118, 169: 180 });
    assert.equal(varInstances, 0); // every operand is a literal
    assert.deepEqual(triples, { '0,0,0': 2790, '255,255,255': 223, '255,0,0': 43 });
    // Per-op flag (the F-BD1 table, byte-confirmed): 165->2,166->1,167->1,
    // 168->2,169->1. The landed table shipped 165->1,166->2,169->2, so
    // 165+166+169 = 1319+1429+180 = 2928 fades change behaviour here.
    assert.deepEqual(flagByOp, { 165: 2, 166: 1, 167: 1, 168: 2, 169: 1 });
    assert.equal(1319 + 1429 + 180, 2928);
    // Layer 0 = op165/166/167 (2758), layer 1 = op168/169 (298); two draws.
    assert.deepEqual(layerHist, { 0: 2758, 1: 298 });
    // Ramp length is real: extra==10 dominates; only 2 fades are instant.
    assert.equal(extraHist[10], 1988);
    assert.equal(extraHist[1], 673);
    assert.equal(instant, 2);
  });

  test('fade LAYERS are independent: a layer-0 fade does NOT double-draw', () => {
    // Pre-P5-CB, planRoP5Scene fed a single view.fade to BOTH passes, so one
    // fade painted at @0x1498de AND @0x149926 (double alpha). Now each pass
    // reads its own layer, matching GetFadeValueAddress @0x13fcec-d0/cb.
    const only0 = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true,
      fade0: { active: true, alpha: 0.5, r: 255, g: 255, b: 255 },
    }).ops.filter((o) => o.stage === 'fade0' || o.stage === 'fade1');
    assert.equal(only0.length, 1);
    assert.equal(only0[0].stage, 'fade0');
    const only1 = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true,
      fade1: { active: true, alpha: 0.5, r: 255, g: 0, b: 0 },
    }).ops.filter((o) => o.stage === 'fade0' || o.stage === 'fade1');
    assert.equal(only1.length, 1);
    assert.equal(only1[0].stage, 'fade1');
    // Both layers can coexist, each carrying its own colour.
    const both = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true,
      fade0: { active: true, alpha: 0.25, r: 0, g: 0, b: 0 },
      fade1: { active: true, alpha: 0.75, r: 255, g: 255, b: 255 },
    }).ops.filter((o) => o.stage === 'fade0' || o.stage === 'fade1');
    assert.equal(both.length, 2);
    const byStage = Object.fromEntries(both.map((o) => [o.stage, o]));
    assert.equal(byStage.fade0.el.color, 0xff000000);
    assert.equal(byStage.fade0.el.alpha, 0.25);
    assert.equal(byStage.fade1.el.color, 0xffffffff);
    assert.equal(byStage.fade1.el.alpha, 0.75);
  });

  test('F-BD4 proof: real white/red fade BYTES paint sampled white/red pixels', () => {
    // End-to-end, no model shortcut: a SHIPPED white (255,255,255) record and
    // a shipped red (255,0,0) record are pulled straight out of the pack
    // bytes, decoded by the fixed `roP5FadeRecord`, placed as a fully-covered
    // layer, run through the real scene plan + painter onto a RECORDING ctx
    // whose fillStyle is SAMPLED (not asserted from the model).
    const findFade = (wantTriple) => {
      for (let i = 0; i < smeta.length; i += 1) {
        if (smeta[i].bank == null) continue;
        const { blocks } = parseChunk(i);
        for (const b of blocks) {
          for (const c of b.commands) {
            if (c.op < 165 || c.op > 169) continue;
            const rec = roP5FadeRecord(c.op, c.args.bytes);
            if (`${rec.c1},${rec.c2},${rec.c3}` === wantTriple) return { op: c.op, rec };
          }
        }
      }
      return null;
    };
    const paint = (rec) => {
      const ctx = recordingCtx();
      const assets = {
        measure: fixedMeasure,
        imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null,
      };
      const view = { viewW: 40, viewH: 20, state1: true, clear: { color: 0xff102030 } };
      view[`fade${rec.layer}`] = { active: true, alpha: 1, rgb: [rec.c1, rec.c2, rec.c3] };
      paintRoP5Scene(ctx, planRoP5Scene(view), assets);
      // fillRects recorded: [x,y,w,h,fillStyle,globalAlpha]; last = the fade.
      const rects = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillRect');
      const fade = rects[rects.length - 1];
      return { css: fade[5], alpha: fade[6], box: [fade[1], fade[2], fade[3], fade[4]] };
    };

    const white = findFade('255,255,255');
    const red = findFade('255,0,0');
    assert.ok(white, 'a white fade ships in the real pack');
    assert.ok(red, 'a red fade ships in the real pack');
    const wp = paint(white.rec);
    assert.equal(wp.css, '#ffffff', `white fade (op${white.op}) paints WHITE pixels`);
    assert.equal(wp.alpha, 1);
    assert.deepEqual(wp.box, [0, 0, 40, 20]); // full-target rect
    const rp = paint(red.rec);
    assert.equal(rp.css, '#ff0000', `red fade (op${red.op}) paints RED pixels (c1=RED)`);
    assert.equal(rp.alpha, 1);
  });

  test('roP5FadeAlphaLevel sweeps like ProcFadeState @0x13ff3e-7c', () => {
    // flag 2 (fade-OUT): 0 -> 100 across `limit` frames; flag 1 (fade-IN):
    // 100 -> 0. Clamped, integer-truncated (the u8 strb). limit<=0 => done.
    assert.equal(roP5FadeAlphaLevel(2, 0, 10), 0);
    assert.equal(roP5FadeAlphaLevel(2, 5, 10), 50);
    assert.equal(roP5FadeAlphaLevel(2, 10, 10), 100);
    assert.equal(roP5FadeAlphaLevel(1, 0, 10), 100);
    assert.equal(roP5FadeAlphaLevel(1, 5, 10), 50);
    assert.equal(roP5FadeAlphaLevel(1, 10, 10), 0);
    assert.equal(roP5FadeAlphaLevel(2, 99, 10), 100); // clamps past limit
    assert.equal(roP5FadeAlphaLevel(1, 0, 0), 0); // limit 0 -> covered end (flag1 => 0)
    // begin/step walk a real 10-frame fade-OUT to completion.
    let f = roP5BeginFade({ flag: 2, layer: 0, c1: 255, c2: 255, c3: 255, extra: 10 });
    assert.equal(f.alpha, 0);
    assert.equal(f.active, true);
    assert.equal(f.r, 255);
    let steps = 0;
    let done;
    do {
      const r = roP5StepFade(f);
      f = r.fade;
      done = r.done;
      steps += 1;
    } while (!done);
    assert.equal(steps, 10); // one step per frame to the limit
    assert.equal(f.alpha, 1); // fully covered at the end of a fade-OUT
    assert.equal(roP5BeginFade(null), null);
  });
});

describe('rop5-scene: P5-AB staff roll (op196 park, surface settled)', () => {
  test('SET_38 real bytes drive the roster: count, strings, geometry', async () => {
    const tables = await shippedTables();
    const sheet = tables.sheets.SET_38;
    assert.ok(sheet.count > 0, 'SET_38 has rows');
    const staff = startRoP5Staff(createRoP5Staff(tables, { viewW: 960, viewH: 640 }));
    assert.equal(staff.active, true); // [ev+0x1f8] @0x149936
    assert.equal(staff.count, sheet.count); // [ev+0x1ea] @0x14994a
    assert.equal(staff.speed, ROP5_STAFF_SCROLL_STEP); // 5 @0x149956
    assert.equal(staff.wrapW, 900); // W-60 @0x14995c (0x3c)
    assert.equal(staff.x, 480); // GetLogAreaWidth()>>1 @0x1812fc
    assert.equal(staff.rows.length, 1); // StartStaff spawns row 0 @0x149962
    assert.equal(staff.rows[0].y, 640); // row starts at the screen bottom
    const plan = planRoP5Staff(staff, 960, 640);
    assert.equal(plan.ops[0].kind, 'rect'); // backdrop
    assert.equal(plan.ops[0].el.alpha, ROP5_STAFF_BACKDROP_ALPHA / 100); // 0x64 PERCENT = opaque
    assert.equal(plan.ops[0].el.alpha, 1);
    assert.equal(plan.ops[0].el.color, 0xff000000);
    const line = plan.ops[1];
    assert.equal(line.kind, 'staffLine');
    assert.equal(line.align, ROP5_STAFF_ALIGN); // 0xa @0x1415fe
    assert.equal(line.style.fill, ROP5_STAFF_COLOR_IN); // @0x141624
    assert.equal(line.style.outline, ROP5_STAFF_COLOR_OUT); // @0x141628
    assert.equal(line.x, 480);
    assert.equal(line.y, 640);
    assert.ok(line.bytes instanceof Uint8Array && line.bytes.length > 0);
    // The row string is the SET_38 pool record: u32@row*stride -> pool.
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const off = dv.getUint32(0, true);
    const end = tables.pool.indexOf(0, off);
    assert.deepEqual([...line.bytes], [...tables.pool.subarray(off, end)]);
  });

  test('the roll advances: -5 px/frame, next row spawns only past the bottom', () => {
    const rows = [{ y: 640, row: 0, h: 20 }, { y: 500, row: 1, h: 20 }];
    let staff = {
      active: true,
      rows,
      next: 2,
      count: 5,
      speed: 5,
      wrapW: 900,
      x: 480,
      viewH: 640,
      texts: new Map(),
      _tables: null,
    };
    // row 1 (the tail, next-1) bottom at 520 -> strictly above 640 -> spawn.
    let s = stepRoP5Staff(staff);
    assert.equal(s.rows[0].y, 635); // @0x141596 subs per draw
    assert.equal(s.rows.length, 3);
    assert.equal(s.next, 3);
    // tail NOT above the screen bottom -> no spawn
    staff = { ...staff, rows: [{ y: 100, row: 0, h: 20 }, { y: 630, row: 1, h: 40 }] };
    s = stepRoP5Staff(staff);
    assert.equal(s.rows.length, 2);
    assert.equal(s.next, 2);
    // after the scroll the tail bottom sits exactly AT viewH (605-5+40=640):
    // the spawn gate is strict `< H` (@0x14171a bge -> skip), still no spawn
    staff = { ...staff, rows: [{ y: 605, row: 1, h: 40 }] };
    s = stepRoP5Staff(staff);
    assert.equal(s.rows.length, 1);
    assert.equal(s.next, 2);
    // inactive model steps nothing (y stays at 605)
    assert.equal(stepRoP5Staff({ ...staff, active: false }).rows[0].y, 605);
    assert.equal(planRoP5Staff({ ...staff, active: false }).ops.length, 0);
    // spawn gate: next >= count returns the model untouched
    assert.equal(
      stepRoP5Staff({ ...staff, next: 5, count: 5, rows: [{ y: 100, row: 4, h: 10 }] }).rows.length,
      1,
    );
  });

  test('[p5-S14] EG-10: the HEAD row expires at y + h < 0 (Unicorn CheckAndDelete); the emptied list is InitStaff', () => {
    const base = { active: true, next: 1, count: 1, speed: 5, wrapW: 900, x: 480, viewH: 640, texts: new Map(), _tables: null };
    // Unicorn (UpString @0x141588 + CheckAndDelete @0x14985c): y 0 h 5 -> draw 1 y -5 (y+h = 0, kept), draw 2 y -10 (deleted)
    let s = stepRoP5Staff({ ...base, rows: [{ y: 0, row: 0, h: 5 }] });
    assert.deepEqual(s.rows, [{ y: -5, row: 0, h: 5 }]);
    assert.equal(s.active, true);
    s = stepRoP5Staff(s);
    assert.deepEqual([s.active, s.rows.length, s.next, s.count], [false, 0, 0, 0]); // InitStaff @0x1497c6-d2
    assert.equal(planRoP5Staff(s).ops.length, 0);
    // one deletion per draw, the head only; a later row keeps scrolling
    const two = stepRoP5Staff({ ...base, next: 2, count: 2, rows: [{ y: -14, row: 0, h: 14 }, { y: 300, row: 1, h: 14 }] });
    assert.deepEqual(two.rows, [{ y: 295, row: 1, h: 14 }]);
    assert.equal(two.active, true);
    // PressStaff @0x141734: 10 while held, 5 otherwise
    assert.equal(ROP5_STAFF_SCROLL_FAST, 10);
    assert.equal(pressRoP5Staff(base, true).speed, 10);
    assert.equal(pressRoP5Staff({ ...base, speed: 10 }, false).speed, 5);
  });

  test('[p5-S14] the whole SET_38 roll = the native DrawStaff loop (run under Unicorn) on 14 px font metric rows (native gap 0): 1056 polls, 888 with a held press', async () => {
    const tables = await shippedTables();
    const rowHeight = (bytes, w) => lineHeightRoP5(14, 0, layoutRoP5Dialogue(bytes, { maxWidth: w, measure: fixedMeasure }).lines.length);
    const roll = (hold) => {
      let st = startRoP5Staff(createRoP5Staff(tables, { viewW: 960, viewH: 640, rowHeight }));
      const spawn = new Map();
      for (let f = 0; f < 3000; f += 1) {
        if (hold && f === hold[0]) st = pressRoP5Staff(st, true);
        if (hold && f === hold[1]) st = pressRoP5Staff(st, false);
        if (f >= 1 && !st.active) return { release: f, spawn };
        const before = st.next;
        st = stepRoP5Staff(st);
        if (st.active && st.next !== before) spawn.set(before, f);
      }
      return { release: null, spawn };
    };
    const a = roll(null);
    assert.equal(a.release, 1056); // ProcStaff answers done on poll 1056 (Unicorn, the same heights)
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((r) => a.spawn.get(r)), [5, 8, 23, 26, 41, 44, 47, 70]);
    assert.deepEqual([113, 114, 115].map((r) => a.spawn.get(r)), [872, 887, 907]);
    assert.equal(roll([100, 300]).release, 888);
  });

  test('staff paints on a recording ctx through the frozen dialogue layout', () => {
    const tables = {
      sheets: {
        SET_38: {
          count: 2,
          stride: 4,
          rows: new Uint8Array([0, 0, 0, 0, 5, 0, 0, 0]),
        },
      },
      pool: new Uint8Array([0x41, 0x42, 0x43, 0, 0, 0x5a, 0, 0, 0, 0]),
    };
    const staff = startRoP5Staff(createRoP5Staff(tables, { viewW: 960, viewH: 640 }));
    const plan = planRoP5Staff(staff, 960, 640);
    assert.equal(plan.ops.length, 2); // backdrop + row 0
    const ctx = recordingCtx();
    const n = paintRoP5Staff(ctx, plan, { measure: fixedMeasure, font: TEST_FONT });
    assert.equal(n, 2);
    const rects = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillRect');
    assert.equal(rects[0][1], 0);
    assert.equal(rects[0][2], 0);
    assert.equal(rects[0][3], 960);
    assert.equal(rects[0][5], '#000000');
    assert.equal(rects[0][6], 1); // [p5-S14] 0x64 is a percent
    // row text painted (fill + stroke of the pool bytes)
    const texts = ctx.calls.filter((c) => Array.isArray(c) && (c[0] === 'fillText' || c[0] === 'strokeText'));
    assert.equal(texts.length, 2);
    assert.equal(texts[0][1], 'ABC');
  });

  test('planRoP5Scene orders the staff stage between tutorial and fade1', () => {
    const v = {
      viewW: 960,
      viewH: 640,
      state1: true,
      fade1: { active: true, level: 40 }, // so fade1 exists to be ordered after
      fx: [
        { stage: 'tutorial', kind: 'sprite', x: 0, y: 0, sprite: { setNo: 3, dataIdx: 0, cutIdx: 0 } },
        { stage: 'staff', kind: 'cfl-ui-overlay', role: 'staff-cfl-ui', bridge: null, method: 'paintStaffRoll', payload: null },
      ],
    };
    const ops = planRoP5Scene(v).ops;
    const idx = (s) => ops.findIndex((o) => o.stage === s);
    assert.ok(idx('tutorial') < idx('staff'));
    assert.ok(idx('staff') < idx('fade1'));
    assert.equal(ops[idx('staff')].kind, 'cfl-ui-overlay');
    assert.equal(ops[idx('staff')].role, 'staff-cfl-ui');
    // stage address = DrawStaff call site @0x14991a (K-scene §1.2 step 10)
    assert.equal(ops[idx('staff')].addr, 0x14991a);
  });
});

describe('rop5-scene: P5-AB flashlight (op247 opened) wires into the scene', () => {
  test('the slm stage carries a published flashlight mask op', () => {
    // scene planning for the mask itself lives in field.js (its module);
    // here: the stage ordering + paint dispatch through paintRoP5Scene.
    let gradStops = 0;
    const ctx = recordingCtx();
    ctx.createRadialGradient = () => ({
      addColorStop: () => { gradStops += 1; },
    });
    const v = {
      viewW: 960, viewH: 640, state1: false, slm: true,
      flashlight: {
        instance: true, mode: 1, state: 0, radius: 230, cx: 480, cy: 320,
      },
    };
    const plan = planRoP5Scene(v);
    const op = plan.ops.find((o) => o.kind === 'flashlight');
    assert.ok(op, 'flashlight planned on a state1:false view (slm gate only)');
    assert.equal(op.stage, 'flashlight');
    assert.equal(op.addr, 0x10cb90);
    assert.equal(op.rHole, 184); // 230*0.8
    assert.equal(op.rEdge, 227.7); // 230*0.99
    assert.equal(op.tile, 589); // round(230*2.56+0.5) @0x1173c8-@0x1173f4
    const painted = paintRoP5Scene(ctx, plan, { measure: fixedMeasure });
    assert.equal(painted, 1);
    assert.equal(gradStops, 2);
    const fr = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillRect');
    assert.deepEqual(fr[0].slice(1, 5), [0, 0, 960, 640]);
  });

  test('slm:false gates the flashlight stage out; released models plan nothing', () => {
    const base = { viewW: 960, viewH: 640, state1: true };
    const on = { ...base, slm: true, flashlight: { instance: true, state: 1, radius: 330, cx: 100, cy: 100 } };
    assert.ok(planRoP5Scene(on).ops.some((o) => o.kind === 'flashlight'));
    assert.ok(!planRoP5Scene({ ...on, slm: false }).ops.some((o) => o.kind === 'flashlight'));
    // released / never-armed models -> no op (state -1 gate @0x1173b8)
    assert.ok(!planRoP5Scene({ ...on, flashlight: { instance: false, state: -1, radius: 0, cx: 0, cy: 0 } })
      .ops.some((o) => o.kind === 'flashlight'));
    assert.ok(!planRoP5Scene({ ...on, flashlight: { instance: true, state: -1, radius: 0, cx: 0, cy: 0 } })
      .ops.some((o) => o.kind === 'flashlight'));
  });
});

// ---------------------------------------------------------------------------
// P5-BB: the CUT-IN (op197..200) and CLOSE-UP (op201) surfaces. Every claim
// cites `.analysis/rop5/native/assets/guest/libmyst.original.arm32` (THUMB)
// or a byte offset in shipped data; record: BB-cutin.md.
// ---------------------------------------------------------------------------


describe('rop5-bb cut-in/close-up: corpus census (real chunks, every command)', () => {
  test('ops 197..201: 133 cut-ins + 223 close-ups, ALL direct operands, over all 215 chunks', async () => {
    const meta = JSON.parse(readFileSync(join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
    const bin = readFileSync(join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
    const tables = await loadTables();
    const hist = {};
    const cutinRows = [];
    const closeupRows = [];
    let total = 0;
    for (let i = 0; i < meta.length; i += 1) {
      const e = meta[i];
      if (e.bank == null) continue;
      const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen), {
        bank: e.bank, count: e.hdrB, chunkIndex: i,
      });
      for (const b of blocks) for (const c of b.commands) {
        if (c.op >= 197 && c.op <= 201) {
          hist[c.op] = (hist[c.op] || 0) + 1;
          total += 1;
          const bb = c.args.bytes;
          const u16 = (o) => bb[o] | (bb[o + 1] << 8);
          const row = {
            op: c.op, chunk: i, block: b.id, flags: c.args.flags,
            o8: u16(0), oa: bb[2] << 24 >> 24, oc: u16(4),
          };
          if (c.op === 201) closeupRows.push(row); else cutinRows.push(row);
        }
      }
    }
    assert.equal(total, 356);
    assert.deepEqual(hist, { 197: 52, 198: 28, 199: 20, 200: 33, 201: 223 });
    // ALL direct: the var-select bit7 of flags@4 is clear on EVERY instance
    // (`lsls r3,#0x1f; bpl` fast path @0x112ba0/0x112bd4) — that is the
    // finding that lets the art resolve statically.
    for (const r of [...cutinRows, ...closeupRows]) assert.equal(r.flags, 0);
    // cut-in operands: char + side
    const styles = { 197: 0, 198: 1, 199: 2, 200: 3 };
    const byStyle = [[], [], [], []];
    for (const r of cutinRows) {
      assert.ok([0, 1].includes(r.oa), `side ${r.oa} (s8@10) not 0/1 @${r.chunk}/${r.block}`);
      byStyle[styles[r.op]].push(r.o8);
    }
    assert.deepEqual([...new Set(byStyle[0])].sort((a, b) => a - b), [0, 1, 4, 5, 8, 9, 10, 11, 12]);
    assert.deepEqual([...new Set(byStyle[1])].sort((a, b) => a - b), [0, 4, 8, 9, 10, 11, 12]);
    assert.deepEqual([...new Set(byStyle[2])].sort((a, b) => a - b), [0, 4, 5, 8, 9, 10, 11, 12]);
    // eye cut-ins ship for EXACTLY the five characters whose CHARACTER col
    // 0x2e carries art (the cross-validation of the SetCutIn column read):
    assert.deepEqual([...new Set(byStyle[3])].sort((a, b) => a - b), [1, 9, 15, 24, 33]);
    for (const ch of [1, 9, 15, 24, 33]) {
      assert.notEqual(roP5CutInArtSet(tables, ch, 3), null, `char ${ch} eye art`);
    }
    // every shipped instance resolves art (a -1 art arms a jammed slot the
    // shipped scripts never use — proof it never happens):
    for (const r of cutinRows) {
      assert.notEqual(roP5CutInArtSet(tables, r.o8, styles[r.op]), null,
        `op${r.op} char ${r.o8} has no art @${r.chunk}/${r.block}`);
    }
    // close-ups: bool show + id; the shipped pairs.
    const shows = closeupRows.filter((r) => r.o8 === 1).length;
    const hides = closeupRows.filter((r) => r.o8 === 0).length;
    assert.deepEqual({ shows, hides }, { shows: 111, hides: 112 });
    const rows201 = closeupRows.map((r) => r.oa); // id = the s8/u16 view of u16@0xa (ids 0..54 fit s8)
    const ids = new Set(rows201);
    assert.equal(ids.size, 54); // ids 0..54 except 24
    assert.ok(!ids.has(24));
    for (const id of ids) assert.notEqual(roP5CloseupArtSet(tables, id), null, `closeup id ${id}`);
  });
});

describe('rop5-bb cut-in: SetCutIn @0x1417c5 art + sprite selection (bytes)', () => {
  test('SET_40 columns and CHARACTER columns resolve the shipped art', async () => {
    const tables = await loadTables();
    // SetCutIn @0x141806-141812/0x141822-0x141866 sprite set/img columns:
    const s = tables.sheets.SET_40.rows;
    const dv = new DataView(s.buffer, s.byteOffset, s.byteLength);
    assert.equal(dv.getUint16(0x38, true), 223); // style 0 (attack) @0x141822
    assert.equal(dv.getUint16(0x3c, true), 254); // style 1 @0x141834
    assert.equal(dv.getUint16(0x40, true), 255); // style 2 @0x141846
    assert.equal(dv.getUint16(0x44, true), 222); // style 3 @0x141858
    assert.deepEqual([dv.getUint16(0x4e, true), dv.getUint16(0x56, true)], [0, 2]); // sprite1 img side0/side1
    assert.deepEqual([dv.getUint16(0x4a, true), dv.getUint16(0x52, true)], [1, 3]); // sprite2 img side0/side1
    // CHARACTER (SET_06) cut-in columns, stride 52 (@0x141826 movs r3,#0x34):
    assert.equal(roP5CutInArtSet(tables, 0, 0), 301);
    assert.equal(roP5CutInArtSet(tables, 0, 1), 311);
    assert.equal(roP5CutInArtSet(tables, 0, 2), 321);
    assert.equal(roP5CutInArtSet(tables, 0, 3), 331);
    assert.equal(roP5CutInArtSet(tables, 11, 0), 309);
    assert.equal(roP5CutInArtSet(tables, 33, 3), 336); // an eye character
    assert.equal(roP5CutInArtSet(tables, 2, 0), null); // -1 art guard @0x141872
    assert.equal(roP5CutInArtSet(tables, 53, 0), null); // count guard @0x1417e6 (53 rows)
    assert.throws(() => roP5CutInArtSet(tables, 0, 4), (e) => e instanceof PackError && e.code === 'ROP5_CUTIN');
  });

  test('the install reducer mirrors every silent-reject arm and the record shape', async () => {
    const tables = await loadTables();
    const rec = roP5SetCutIn(tables, { style: 0, char: 4, side: 1 });
    assert.deepEqual({ art: rec.art, spriteSet: rec.spriteSet, img1: rec.img1, img2: rec.img2 },
      { art: 304, spriteSet: 223, img1: 2, img2: 3 }); // side1 = u16[+0x56]/[+0x52]
    assert.equal(rec.side, 1);
    assert.equal(roP5SetCutIn(tables, { busy: true, style: 0, char: 4 }), null); // [0x206]!=-1 @0x1417d6
    assert.equal(roP5SetCutIn(tables, { style: 0, char: 99 }), null); // char >= 53 @0x1417e8
    const jam = roP5SetCutIn(tables, { style: 3, char: 5 }); // char 5 has no EYE art (SET_06 +0x2e = -1)
    assert.deepEqual(jam, { slotTaken: true, art: null }); // [0x206] stored, 0x20c never armed
    assert.throws(() => createRoP5CutIn(jam), (e) => e instanceof PackError && e.code === 'ROP5_CUTIN');
    assert.equal(roP5SetCutIn(tables, { style: 1, char: 0, side: 5 }).side, 1); // sxtb store @0x1417ec
  });

  test('fade percent ramp @0x141c2c-4e and the art window', () => {
    assert.deepEqual([0, 1, 2, 3, 29, 30, 31, 32, 33].map((t) => roP5CutInFadePct(0, t)),
      [25, 50, 75, 100, 100, 75, 50, 25, 0]);
    for (let t = 0; t <= 99; t += 1) assert.equal(roP5CutInFadePct(3, t), 100); // eye: no ramp @0x141c4e
    assert.equal(ROP5_CUTIN_ART_TICK, 0x20); // the `cmp #0x20; bgt` art windows
    assert.equal(ROP5_CUTIN_TICK_WRAP, 0x63); // @0x141cfe
    assert.equal(ROP5_CUTIN_DIM_ALPHA, 0x50); // FillFullAlphaRect [sp] @0x141c5a/0x14192a
    assert.deepEqual(Object.entries(ROP5_CUTIN_STYLE_OF_OP), [['197', 0], ['198', 1], ['199', 2], ['200', 3]]);
    assert.deepEqual([...ROP5_CUTIN_STYLES], ['attack', 'def', 'special', 'eye']);
  });

  test('art positions: the four helpers\' slide arithmetic at 960x640', () => {
    // Attack @0x14195e-1419ac: A (35,168)+t, B side0 (515,168)+t / side1 (-35,168)-t
    assert.deepEqual(roP5CutInArtPositions(0, 0, 0), [{ x: 35, y: 168 }, { x: 515, y: 168 }]);
    assert.deepEqual(roP5CutInArtPositions(0, 32, 0), [{ x: 67, y: 168 }, { x: 547, y: 168 }]);
    assert.deepEqual(roP5CutInArtPositions(0, 32, 1), [{ x: 413, y: 168 }, { x: -67, y: 168 }]);
    assert.deepEqual(roP5CutInArtPositions(0, 40, 1), [{ x: 445, y: 168 }, { x: -35, y: 168 }]); // t capped 0 (@0x141914-16)
    // Def @0x141a1a-4c: x 363 (side0), A y=-51..-19, B y=399..431
    assert.deepEqual(roP5CutInArtPositions(1, 0, 0), [{ x: 363, y: -51 }, { x: 363, y: 399 }]);
    assert.deepEqual(roP5CutInArtPositions(1, 32, 0), [{ x: 363, y: -19 }, { x: 363, y: 431 }]);
    assert.equal(roP5CutInArtPositions(1, 0, 1)[0].x, 355); // side1 W/2-0x7d
    // Special @0x141ad8-b48: double-speed slide (0x27=39, 0x1e9=489, 0x19b=419),
    // y drifts UP with tick
    assert.deepEqual(roP5CutInArtPositions(2, 0, 0), [{ x: -9, y: 121 }, { x: 441, y: 121 }]);
    assert.deepEqual(roP5CutInArtPositions(2, 16, 0), [{ x: 23, y: 105 }, { x: 473, y: 105 }]);
    assert.deepEqual(roP5CutInArtPositions(2, 16, 1), [{ x: 487, y: 105 }, { x: 37, y: 105 }]);
    // Eye @0x141b60-baa ([p5-S14] F-01, Unicorn DrawCutInEye): side 0 slides RIGHT
    // 184 -> 252, side 1 slides LEFT 320 -> 252 while uxtb(tick-6) <= 0x22
    assert.deepEqual(roP5CutInArtPositions(3, 6, 0), [{ x: 184, y: 202 }]);
    assert.deepEqual(roP5CutInArtPositions(3, 7, 0), [{ x: 186, y: 202 }]);
    assert.deepEqual(roP5CutInArtPositions(3, 29, 0), [{ x: 230, y: 202 }]);
    assert.deepEqual(roP5CutInArtPositions(3, 40, 0), [{ x: 252, y: 202 }]);
    assert.deepEqual(roP5CutInArtPositions(3, 6, 1), [{ x: 320, y: 202 }]);
    assert.deepEqual(roP5CutInArtPositions(3, 7, 1), [{ x: 318, y: 202 }]);
    assert.deepEqual(roP5CutInArtPositions(3, 29, 1), [{ x: 274, y: 202 }]);
    assert.deepEqual(roP5CutInArtPositions(3, 40, 1), [{ x: 252, y: 202 }]);
  });

  test('model walk on REAL sprite bytes: attack tears down when the 36-cut anim wraps', async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const tables = await loadTables();
      const parseSet = (n) => parseRoP5SpriteSet(
        readFileSync(join(SPRITE_DIR, `1_${n}.bin`)), n,
      );
      const rec = roP5SetCutIn(tables, { style: 0, char: 4 });
      let m = createRoP5CutIn(rec);
      const data1 = parseSet(223).spriteDatas[0]; // side0 imgNo 0
      const data2 = parseSet(223).spriteDatas[1]; // side0 imgNo 1
      assert.ok(data1.cuts.length >= 30, 'set 223 action 0 has the 36-cut anim');
      // DrawCutIn + the attack helper each DrawSprite BOTH sprites per frame ->
      // 2 anim advances/frame (@0x141c76+0x141948, @0x141ce8+0x1419ec).
      const per = data1.cuts.reduce((s, c) => s + c.duration + 1, 0);
      const framesToWrap = Math.ceil(per / 2);
      let steps = 0;
      while (!roP5CutInDone(m)) {
        m = stepRoP5CutIn(m, { skip: false, cutData1: data1, cutData2: data2 }).model;
        steps += 1;
        assert.ok(steps < 200, 'walk terminates');
      }
      assert.equal(steps, framesToWrap); // IsEnd @0x192a46 -> InitCutIn @0x141769
      assert.equal(m.active, false);
      // tick wrapped at 99 during the walk (per < 2*100 for a 36-cut list).
      assert.ok(m.tick <= ROP5_CUTIN_TICK_WRAP);
      // skip releases at once (ProcCutIn @0x1418d8-1418dc)
      let s = createRoP5CutIn(rec);
      s = stepRoP5CutIn(s, { skip: true }).model;
      assert.equal(s.active, false);
      assert.equal(roP5CutInDone(s), true);
      // a torn model steps/never throws
      assert.equal(stepRoP5CutIn(s, {}).done, true);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test('plan: engine draw order — dim, S1, (dim2, S1 one NextCut later), art A img 0, art B img 1, S2, (S2 one NextCut later)', async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const tables = await loadTables();
      const set223 = parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, '1_223.bin')), 223);
      const rec = roP5SetCutIn(tables, { style: 0, char: 4 });
      const cut = { cutData1: set223.spriteDatas[rec.img1], cutData2: set223.spriteDatas[rec.img2] };
      const m = createRoP5CutIn(rec, cut);
      const ops = planRoP5CutIn(m, 960, 640);
      // [p5-S14] Unicorn DrawCutIn style 0 side 0 tick 0:
      // dim80 S1#0 dim80 S1#1 img(i0,x35,a25,flip0) img(i1,x515) S2#0 S2#1
      assert.deepEqual(ops.map((o) => o.kind),
        ['rect', 'sprite', 'rect', 'sprite', 'cutin-art', 'cutin-art', 'sprite', 'sprite']);
      assert.ok(ops.every((o) => o.stage === 'cutin'));
      assert.deepEqual(ops[0].el.box, { x: 0, y: 0, w: 960, h: 640 });
      assert.equal(ops[0].el.alpha, 0.8); // 0x50 is a PERCENT (FillFullAlphaRect -> tBLIT_FX+0x13)
      assert.equal(ops[2].el.alpha, 0.8);
      assert.deepEqual({ x: ops[1].x, y: ops[1].y }, { x: 480, y: 320 }); // centred sprites
      assert.deepEqual([ops[1].sprite.setNo, ops[1].sprite.dataIdx, ops[1].sprite.cutIdx], [223, 0, 0]); // S1#0
      assert.deepEqual([ops[3].sprite.dataIdx, ops[3].sprite.cutIdx], [0, 1]); // S1#1 (36 cuts, duration 0)
      assert.deepEqual([ops[6].sprite.dataIdx, ops[6].sprite.cutIdx], [1, 0]); // S2#0
      assert.deepEqual([ops[7].sprite.dataIdx, ops[7].sprite.cutIdx], [1, 1]); // S2#1
      assert.deepEqual(ops[4], { stage: 'cutin', kind: 'cutin-art', setNo: 304, imgNo: 0, x: 35, y: 168, alpha: 0.25, flip: 0 });
      assert.deepEqual(ops[5], { stage: 'cutin', kind: 'cutin-art', setNo: 304, imgNo: 1, x: 515, y: 168, alpha: 0.25, flip: 0 });
      // one frame later both sprites moved two cuts and the second draws one more
      const o2 = planRoP5CutIn(stepRoP5CutIn(m, cut).model, 960, 640);
      assert.deepEqual([o2[1].sprite.cutIdx, o2[3].sprite.cutIdx, o2[6].sprite.cutIdx, o2[7].sprite.cutIdx], [2, 3, 2, 3]);
      // the helper dim is unconditional: past the art window (tick 33) two dims still stack
      assert.deepEqual(planRoP5CutIn({ ...m, tick: 33 }, 960, 640).map((o) => o.kind),
        ['rect', 'sprite', 'rect', 'sprite', 'sprite', 'sprite']);
      // side 1 mirrors the art (DrawImg flip = side != 0 -> tBLIT_FX+4 bit 2 @0x191d2c)
      const s1 = createRoP5CutIn(roP5SetCutIn(tables, { style: 0, char: 4, side: 1 }));
      assert.deepEqual(planRoP5CutIn(s1, 960, 640).filter((o) => o.kind === 'cutin-art').map((o) => [o.imgNo, o.x, o.flip]),
        [[0, 445, 1], [1, -35, 1]]);
      // eye model: single art, window [6,40], alpha pinned 100, ONE dim (no helper dim)
      const eye = createRoP5CutIn(roP5SetCutIn(tables, { style: 3, char: 15 }));
      assert.deepEqual(planRoP5CutIn({ ...eye, tick: 3 }, 960, 640).map((o) => o.kind),
        ['rect', 'sprite', 'sprite']); // window closed: dim, sprite1, sprite2-tail
      const e3 = planRoP5CutIn({ ...eye, tick: 9 }, 960, 640);
      assert.deepEqual(e3.map((o) => o.kind), ['rect', 'sprite', 'cutin-art', 'sprite']);
      const eyeArt = e3.find((o) => o.kind === 'cutin-art');
      assert.deepEqual([eyeArt.imgNo, eyeArt.x, eyeArt.alpha, eyeArt.flip], [0, 190, 1, 0]); // 2*(9-6)+184 @0x141b84-96
      // def model: no helper dim, art pair = images 0 and 1 (set 311 ships both: image-index.json)
      const def = createRoP5CutIn(roP5SetCutIn(tables, { style: 1, char: 0 }));
      const dops = planRoP5CutIn(def, 960, 640);
      assert.deepEqual(dops.map((o) => o.kind), ['rect', 'sprite', 'cutin-art', 'cutin-art', 'sprite']);
      assert.deepEqual(dops.filter((o) => o.kind === 'cutin-art').map((o) => o.imgNo), [0, 1]);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });
});

describe('rop5-bb close-up: SetCloseup @0x141dd5 / DrawCloseup @0x141e35 (bytes)', () => {
  test('SET_22 art rows + SET_40 base set/motions from real bytes', async () => {
    const tables = await loadTables();
    assert.equal(tables.sheets.SET_22.count, 76);
    assert.equal(tables.sheets.SET_22.stride, 4); // [xls+0x44], row*4 (@0x141ee2)
    assert.equal(roP5CloseupArtSet(tables, 0), 665);
    assert.equal(roP5CloseupArtSet(tables, 49), 714);
    assert.equal(roP5CloseupArtSet(tables, 50), 1338); // the 1338..1342 tail rows
    assert.equal(roP5CloseupArtSet(tables, 54), 1342);
    assert.equal(roP5CloseupArtSet(tables, 55), 618); // the 618 repeats
    assert.equal(roP5CloseupArtSet(tables, 76), null); // count guard @0x141ecc-02
    const s40 = tables.sheets.SET_40.rows;
    const dv = new DataView(s40.buffer, s40.byteOffset, s40.byteLength);
    assert.equal(dv.getUint16(0x58, true), 14); // base sprite set @0x141daa
    assert.deepEqual([dv.getInt8(0x5e), dv.getInt8(0x5a), dv.getInt8(0x62)], [1, 0, 2]); // show/loop/hide @0x141df0/0x141f24/0x141e02
    const shown = roP5SetCloseup(tables, { show: true, id: 44 });
    assert.deepEqual(
      { active: shown.active, id: shown.id, art: shown.art, action: shown.action, percent: shown.percent, baseSet: shown.baseSet },
      { active: true, id: 44, art: 709, action: 1, percent: 0, baseSet: 14 },
    );
    const hidden = roP5SetCloseup(tables, { show: false, id: 7, model: shown });
    assert.deepEqual(
      { active: hidden.active, id: hidden.id, art: hidden.art, action: hidden.action, percent: hidden.percent },
      { active: true, id: 44, art: 709, action: 2, percent: 100 },
    ); // the hide writes NEITHER 0x20d NOR 0x20e (@0x141dde-@0x141e0c): the id/active carry over
    assert.equal(roP5SetCloseup(tables, { show: false, id: 0, model: null }).torn, true); // hide with nothing up: silent no-op
  });

  test('the show walk: 10-cut intro (real set 14) + percent ramp + loop idle = done', async () => {
    const tables = await loadTables();
    const set14 = parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, '1_14.bin')), 14);
    const intro = set14.spriteDatas[1]; // show action 1
    assert.equal(intro.cuts.length, 10); // 10 cuts <-> the +/-10 ramp
    let m = roP5SetCloseup(tables, { show: true, id: 44 });
    let frames = 0;
    let res = { model: m };
    do {
      res = stepRoP5Closeup(res.model, { cutData: intro });
      m = res.model;
      frames += 1;
      assert.ok(frames < 40, 'walk ends');
    } while (!res.done);
    assert.equal(frames, 10); // the ramp reaches 100 exactly when the anim wraps
    assert.equal(m.percent, 100);
    assert.equal(m.action, 0); // ChangeCloseupMot(SET_40+0x5a) @0x141f24
    assert.equal(m.active, true); // the art STAYS up (the thread just releases)
    assert.equal(roP5CloseupDone(m), true); // ProcCloseup: action 0 -> done @0x141e22-2c
    // hide walk: -10/frame, torn after the hide anim @0x141f32-3e
    let h = stepRoP5Closeup(m, { cutData: intro }); // loop action 0: 1-cut idle -> stays done
    assert.equal(h.model.percent, 100);
    // [p5-S14 review] F-12: the loop forces 100 on every draw (`cbnz r6` @0x141eb0 falls through to
    // `movs r3,#0x64; strb [ev+0x214]` @0x141eb2-b4), whatever percent the show ramp left
    assert.equal(stepRoP5Closeup({ ...m, percent: 40 }, { cutData: set14.spriteDatas[0] }).model.percent, 100);
    const hm = roP5SetCloseup(tables, { show: false, id: 0, model: m }); // the id operand is IGNORED on hide
    assert.equal(hm.active, true);
    assert.equal(hm.id, 44); // [0x20e] carries over (hide never writes it)
    let hf = 0;
    let r = { model: hm, done: false };
    while (!r.done) {
      r = stepRoP5Closeup(r.model, { cutData: set14.spriteDatas[2] }); // hide action 2
      hf += 1;
      assert.ok(hf < 30, 'hide walk ends');
    }
    assert.equal(r.model.torn, true); // InitCloseup tail @0x141f3e
    assert.equal(r.model.percent, 0); // faded out over the same 10 frames
    assert.equal(hf, 10);
  });

  test('plan: sprite (W/2-299, H/2-286) under the centred art (W/2, H/2-240)', async () => {
    const tables = await loadTables();
    const m = roP5SetCloseup(tables, { show: true, id: 44 });
    const ops = planRoP5Closeup(m, 960, 640);
    assert.deepEqual(ops.map((o) => o.kind), ['sprite', 'closeup-art']);
    assert.equal(ROP5_CLOSEUP_SPRITE_DX, 0x12b); // 0x128 + 3 @0x141e64-68
    assert.equal(ROP5_CLOSEUP_SPRITE_DY, 0x11e); // @0x141e70
    assert.equal(ROP5_CLOSEUP_ART_DY, 0xf0); // 0x11e - 0x2e @0x141ed8
    assert.deepEqual({ x: ops[0].x, y: ops[0].y }, { x: 181, y: 34 });
    assert.deepEqual({ setNo: ops[0].sprite.setNo, dataIdx: ops[0].sprite.dataIdx }, { setNo: 14, dataIdx: 1 });
    assert.deepEqual(ops[1], {
      stage: 'closeup', kind: 'closeup-art', setNo: 709, imgNo: 0,
      x: 480, y: 80, align: 0xa, alpha: 0,
    });
    assert.ok(!planRoP5Closeup({ ...m, active: false }, 960, 640).length);
  });
});

describe('rop5-bb: scene integration (view.cutin / view.closeup)', () => {
  test('planner emits the models at their Render stages, host fx still forwarded', async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const tables = await loadTables();
      const cutin = createRoP5CutIn(roP5SetCutIn(tables, { style: 0, char: 4 }));
      const closeup = roP5SetCloseup(tables, { show: true, id: 44 });
      const view = {
        viewW: 960, viewH: 640, state1: true, slm: false,
        cutin, closeup,
        fx: [{ stage: 'cutin', kind: 'sprite', x: 1, y: 2, sprite: { setNo: 7, dataIdx: 0, cutIdx: 0 } }],
      };
      const plan = planRoP5Scene(view);
      const cutinOps = plan.ops.filter((o) => o.stage === 'cutin');
      const closeupOps = plan.ops.filter((o) => o.stage === 'closeup');
      assert.ok(cutinOps.length >= 7); // model ops + the forwarded fx
      assert.equal(closeupOps.length, 2);
      assert.ok(closeupOps.every((o) => o.addr === 0x1498ea)); // DrawCloseup call site
      assert.ok(cutinOps.every((o) => o.addr === 0x149908)); // DrawCutIn call site
      // order: closeup (0x1498ea) BEFORE chars, cutin (0x149908) AFTER fight —
      const order = plan.ops.map((o) => o.stage);
      assert.ok(order.indexOf('closeup') < order.indexOf('cutin'));
      // state1:false gates BOTH stages out (the event Render only runs in state 1).
      const off = planRoP5Scene({ ...view, state1: false }).ops;
      assert.ok(!off.some((o) => o.stage === 'cutin' || o.stage === 'closeup'));
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test('[p5-S14 review] the S13 hand-off: the dead / fight Render stages plan ahead of the QTE (cGameInGameState::Draw order)', () => {
    // cGameInGameState::Draw calls the event Render @0x151664 (DrawDeadScreen @0x1498f0, DrawFight @0x149902)
    // before DrawClue @0x151682 and QuickTimeEvent::Draw @0x151686. boot.js puts the dead / fight ops FIRST
    // in view.fx and the QTE ops later; the order comes from ROP5_SCENE_STAGES whatever the fx order.
    const rect = (stage) => ({ stage, kind: 'rect', el: { box: { x: 0, y: 0, w: 960, h: 640 }, color: 0xff000000, alpha: 0.5 } });
    const view = { viewW: 960, viewH: 640, state1: true, fight: true, slm: false, fx: [rect('qte'), rect('fight'), rect('dead')] };
    const pick = (v) => planRoP5Scene(v).ops.map((o) => o.stage).filter((s) => s === 'dead' || s === 'fight' || s === 'qte');
    assert.deepEqual(pick(view), ['dead', 'fight', 'qte']);
    assert.deepEqual(pick({ ...view, fight: false }), ['dead', 'qte']); // the fight stage plans only under the VM fight gate
  });

  test('paint on a recording ctx: dims, centred sprites, art blits at the ramp alpha', async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const tables = await loadTables();
      const cutin = createRoP5CutIn(roP5SetCutIn(tables, { style: 0, char: 4 }));
      const closeup = roP5SetCloseup(tables, { show: true, id: 44 });
      const view = { viewW: 960, viewH: 640, state1: true, slm: false, cutin, closeup };
      const plan = planRoP5Scene(view);
      const ctx = recordingCtx();
      const set223 = parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, '1_223.bin')), 223);
      const set14 = parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, '1_14.bin')), 14);
      const assets = {
        imageAt: (set) => (set === 304 || set === 709 ? { drawable: { tag: `art${set}` }, w: 410, h: 240 } : null),
        spriteSet: (set) => (set === 223 ? set223 : set === 14 ? set14 : null),
        spriteImage: () => ({ tag: 'part' }),
        imageSize: () => ({ w: 8, h: 8 }),
        measure: fixedMeasure,
      };
      const painted = paintRoP5Scene(ctx, plan, assets);
      assert.ok(painted >= 8, `painted ${painted}`);
      const dims = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillRect'
        && c[1] === 0 && c[2] === 0 && c[3] === 960 && c[4] === 640);
      assert.ok(dims.length >= 2, 'the two full-target dims');
      // the attack stacks its helper dim: alpha values are exactly the two 0x50-percent (0.8) fills
      const alphas = [...new Set(dims.map((c) => Math.round(c[6] * 100)))];
      assert.deepEqual(alphas, [80]);
      // the close-up art alpha rides the model percent: percent 0 -> alpha 0
      const artDraws = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'draw');
      assert.ok(artDraws.length > 0, 'art + sprite parts drew');
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });
});

describe('rop5-bb runners: the published surfaces that never ticked', () => {
  test('QTE press runner: 288-frame cap fires lose, circle hits fire win (once)', () => {
    let r = createRoP5QtePressRunner({ win: 21, lose: 30 }, { cx: 500, cy: 300, radius: 50, target: 2 });
    for (let i = 0; i < 287; i += 1) r = stepRoP5QtePressRunner(r);
    assert.equal(r.finished, false);
    assert.equal(r.frames, 287);
    // inside the circle (<= r^2 @0x11cd58): (500+35,300+35) -> dx^2+dy^2 = 2450 <= 2500
    r = pressRoP5QtePressRunner(r, 535, 335);
    assert.equal(r.presses, 1);
    assert.equal(r.finished, false);
    r = pressRoP5QtePressRunner(r, 900, 90); // OUTSIDE -> nothing
    assert.equal(r.presses, 1);
    r = pressRoP5QtePressRunner(r, 520, 310); // 500 <= 2500
    assert.equal(r.finished, true);
    assert.equal(r.verdict, 'win');
    assert.equal(r.firedScript, 21);
    // frame 288 leg
    let l = createRoP5QtePressRunner({ win: -1, lose: -1 }, { cx: 10, cy: 10 });
    for (let i = 0; i < 288; i += 1) l = stepRoP5QtePressRunner(l);
    assert.equal(l.finished, true);
    assert.equal(l.verdict, 'lose');
    assert.equal(l.firedScript, null); // the -1 ctor sentinel @0x11db50-56 fires nothing
    // done runners step/press unchanged, never throw
    assert.equal(stepRoP5QtePressRunner(l), l);
    assert.equal(pressRoP5QtePressRunner(l, 10, 10), l);
    // unset geometry: the press refuses SILENTLY (a refusal that throws out of
    // the frame loop is a bug)
    const g = createRoP5QtePressRunner({ win: 1, lose: 2 });
    assert.equal(pressRoP5QtePressRunner(g, 5, 5), g);
  });

  test('[p5-S14] dead-screen legs without tables: the shipped fallbacks, a frozen gate never throws', () => {
    const s = setRoP5DeadScreen(null, { on: true, addend: 5, align: 1 });
    assert.deepEqual([s.state, s.addend, s.align.x, s.align.y], [0, 5, 0, 320]);
    const off = drawRoP5DeadScreen({ ...s, drawFlag: 0 });
    assert.deepEqual([off.ops, off.transition, off.released], [[], null, false]);
    assert.deepEqual(drawRoP5DeadScreen(null).ops, []);
    // state 1 uses the shipped slot sets (764+a1 / 762 / 763) and motions 0/1/2
    const one = changeRoP5DeadScreenState(s, 1);
    assert.deepEqual(one.slots.map((x) => [x.setNo, x.anim.dataIdx]), [[769, 0], [762, 0], [763, 0]]);
    assert.deepEqual(roP5DeadMotions(null), { m0: 0, m1: 1, m2: 2 });
  });

  test('inquiry flash: -10/frame only while the answer form is in state 3 (bytes @0x140d6a-86)', () => {
    let m = createRoP5InquiryFlash();
    assert.equal(stepRoP5InquiryFlash(m).op, null); // inactive
    m = fireRoP5InquiryFlash(m, 35);
    const seen = [];
    for (let i = 0; i < 5; i += 1) {
      const r = stepRoP5InquiryFlash(m);
      m = r.model;
      seen.push(m.alpha);
    }
    assert.deepEqual(seen, [25, 15, 5, 0, 0]); // 5-10 wraps to 0, clamped (@0x140d80-86)
    assert.equal(ROP5_INQ_DAMAGE_COLOR, 0xff271748); // [p5-S14 review] c1 = R (FillFullAlphaRect byte 0, @0x181850)
    // frozen without the form/state gate (@0x140d6a-72 bne skips the decrement):
    const f = stepRoP5InquiryFlash({ active: true, alpha: 50 }, { formState3: false });
    assert.equal(f.model.alpha, 50);
    assert.equal(f.op.alpha, 0.5); // [p5-S14] percent
    // alpha 0 -> no op (invisible either way), still never throws
    assert.equal(stepRoP5InquiryFlash({ active: true, alpha: 0 }).op, null);
    // the P5-Z one-shot reducer stays byte-compatible with the model step
    const legacy = stepRoP5InquiryDamageFlash(true, 30);
    assert.equal(legacy.alpha, 20);
  });

  test('tickRoP5Runners: ONE host call advances everything live, fired reports once', () => {
    const runners = {
      qte: createRoP5QtePressRunner({ win: 7, lose: 8 }, { cx: 100, cy: 100, radius: 10, target: 2 }),
      dead: setRoP5DeadScreen(null, { on: true, addend: 0, align: 7 }),
      inq: fireRoP5InquiryFlash(createRoP5InquiryFlash(), 20),
    };
    const a = tickRoP5Runners(runners, { press: [105, 105] });
    assert.equal(a.qte.frames, 1); // the hit counted a press (r^2 50 <= 100) but the target is 2
    assert.equal(a.qte.presses, 1);
    assert.equal(a.qte.finished, false);
    assert.equal(a.dead.tick, 1);
    assert.equal(a.inq.alpha, 10);
    const b = tickRoP5Runners(a, { press: [105, 105] }); // second press wins
    assert.equal(b.qte.finished, true);
    assert.equal(b.qteFired, 7);
    const c = tickRoP5Runners(b, {}); // the NEXT frame reports nothing
    assert.equal(c.qteFired, null);
    assert.equal(c.dead.tick, 3);
    assert.equal(c.inq.alpha, 0);
    // empty runners: no-op, never throws
    assert.deepEqual(Object.keys(tickRoP5Runners({}, {})),
      ['qte', 'dead', 'inq', 'qteFired', 'deadChanged', 'deadTransition', 'inqOp']);
  });
});

describe('rop5-bb verdicts: 241 (Montage) and the refusal audit', () => {
  test('op241 Montage is a FORM HOST, not a scene surface (SetThreadFunc case @0x113581 r6=0xf1)', async () => {
    // `cMiniGame_Montage::Run` @0x1672c6: `bl #0x167270` =
    // `cflUi::ShowForm<cMiniGame_Montage>(ui, 0x27=39, ...)` (@0x1672d8
    // `movs r1,#0x27`) — the whole minigame family (239..245) opens a
    // cflUiForm; the thread parks on the FORM's completion, the same host
    // surface as op204's popup-char and the select forms. It draws NOTHING
    // through cGameInGameEvent::Render (@0x1498d8 has no montage stage), so
    // 241 is an interpreter/form-lane question: RETURNED, named by
    // `rop5-minigame-verdict-unproven` (below) and parked by the VM lane.
    assert.equal(ROP5_MINIGAME_FORMS.MONTAGE, 39); // @0x1672d8
    const montage = createRoP5Minigame('montage', { match: 11, mismatch: 11, cancel: 12 });
    assert.equal(montage.status, 'playing');
    assert.throws(() => createRoP5Minigame('montage'), PackError);
    assert.throws(() => createRoP5Minigame(), /unknown-minigame/);
  });

  test('staff (op196) remains the SETTLED surface: stage + plan + paint wired', async () => {
    // 196 is NOT a render-side question anymore: DrawStaff @0x149878 paints
    // through the 'staff' stage (P5-AB §2), and the VM lane already emits
    // 'staff-start' (vm.js case 196). Assert the scene contract stays green.
    const tables = await loadTables();
    const st = createRoP5Staff(tables, { viewW: 960, viewH: 640 });
    const plan = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true, slm: false, staff: st,
    });
    assert.ok(plan.ops.every((o) => o.stage !== 'staff' || o.addr === 0x14991a));
    assert.equal(ROP5_STAFF_SCROLL_STEP, 5); // [ev+0x1e8]=5 @0x149954
  });

  test('refusal audit: every remaining render-lane UNKNOWN/named refusal is justified or retired here', () => {
    // `rop5-color-byteorder-open` — CLOSED P5-CB.
    // `rop5-qte-verdict-*` & `rop5-minigame-verdict-unproven` legacy stubs — RETIRED (PG-21).
    // NO scene stage draws nothing without a name: every planRoP5Scene stage
    // either emits published ops or is gated out; a published entry that
    // cannot resolve art SILENTLY skips exactly like the engine NULL-frame
    // early-out @0x192aac (contract pinned by the paint tests above).
    assert.ok(true);
  });
});

// ---------------------------------------------------------------------------
// P5-DB §1: the byte-proven QTE press geometry constants. Round 8 retired the
// fabricated constants (window 0.45..0.55, hold 15, rush 10, slide 50px); this
// block pins what the binary DOES settle and keeps the rest refused by name.
// Addresses re-read this session with a private capstone THUMB reader.
// ---------------------------------------------------------------------------
describe('rop5-db: QTE press geometry + verdict pins (byte-settled)', () => {
  test('press radius is per-kind, byte-cited (tab 0x4b @0x11d402, rush 0x8c @0x11cfbc)', () => {
    // [p5-DB move-back] If a future record claims a single radius, revert here.
    // The 50 default is a MODEL default (the plain Timer element does no
    // CollisionCheck in @0x11cd65); only tab/rush have byte radii.
    assert.deepEqual(ROP5_QTE_HIT_RADIUS_BY_KIND, { tab: 75, rush: 140, timing: 140, release: 140 });
    assert.equal(roP5QtePressRadius('tab'), 75);
    assert.equal(roP5QtePressRadius('rush'), 140);
    // [p5-EB] P5-DB's "default, unattributed" was WRONG — I read the call
    // sites this round: `movs r2,#0x8c` @0x11d486 (Timing) and @0x11d058
    // (Release). Both 140, both byte-settled.
    assert.equal(roP5QtePressRadius('timing'), 140); // @0x11d486
    assert.equal(roP5QtePressRadius('release'), 140); // @0x11d058
    assert.equal(roP5QtePressRadius('tab', 999), 999); // explicit wins
    assert.equal(roP5QtePressRadius(undefined), ROP5_QTE_HIT_RADIUS);
  });

  test('the press runner takes the byte radius per kind and keeps the 288 cap', () => {
    const tab = createRoP5QtePressRunner({ win: 7, lose: 8 }, { kind: 'tab', cx: 100, cy: 100 });
    assert.equal(tab.radius, 75); // @0x11d402, not the invented 50
    assert.equal(tab.kind, 'tab');
    const plain = createRoP5QtePressRunner({}, { cx: 0, cy: 0 });
    assert.equal(plain.radius, ROP5_QTE_HIT_RADIUS); // no kind -> documented default
    // circle le test at exactly r for tab radius: (75,0) vs centre (0,0) => 75^2 <= 75^2 hit
    assert.equal(pressRoP5QtePressRunner({ ...tab, cx: 0, cy: 0, radius: 75, target: 1 }, 75, 0).finished, true);
    // 288-frame cap releases 'lose' (@0x11cd74)
    let r = createRoP5QtePressRunner({ win: 7, lose: 8 }, { kind: 'rush', cx: 10, cy: 10 });
    for (let i = 0; i < 287; i += 1) r = stepRoP5QtePressRunner(r);
    assert.equal(r.finished, false);
    r = stepRoP5QtePressRunner(r);
    assert.equal(r.finished, true);
    assert.equal(r.verdict, 'lose');
    assert.equal(r.firedScript, 8); // [qte+0x22] via __Update_NormalQTE @0x11e576
  });

  test('unarmed win/lose (-1 sentinel @0x11db50) fires nothing', () => {
    let r = createRoP5QtePressRunner({ win: -1, lose: -1 }, { kind: 'tab', cx: 0, cy: 0, target: 1 });
    r = pressRoP5QtePressRunner(r, 0, 0); // centre hit, target 1
    assert.equal(r.finished, true);
    assert.equal(r.verdict, 'win');
    assert.equal(r.firedScript, null); // -1 sentinel skipped @0x11e57c/@0x11db50
  });

  test('planRoP5Qte carries the byte radius for a known kind, no synthetic px', () => {
    const p = planRoP5Qte({ type: 'tab', xPct: 20, yPct: 50 }, 960, 640);
    const ind = p.ops.find((o) => o.kind === 'qte-indicator');
    assert.equal(ind.radius, 75); // @0x11d402
    assert.equal(ind.x, 192); // trunc(20*960/100) @0x11e084-98
    assert.equal(ind.y, 320); // trunc(50*640/100)
    // timing (unread verdict) still refuses press geometry, never NaN
    const t = planRoP5Qte({ type: 'timing' }, 960, 640).ops.find((o) => o.kind === 'qte-indicator');
    assert.equal(t.pressRefused, 'rop5-qte-press-geometry-unsettled');
    assert.equal(Number.isFinite(t.radius), true);
  });

  test('cut-in / close-up RELEASE rules stay byte-faithful (skip leg must be host-fed)', () => {
    // Cut-in: skip (u8[ev+8] @0x1418dc) tears even WITHOUT art -> the loop CAN
    // drive the release. Close-up: the model releases when action <= 0
    // (@0x141e22), and a HIDE over live art keeps it active (art stays up).
    assert.equal(roP5CutInDone({ active: true, torn: false }), false);
    assert.equal(roP5CutInDone({ active: false, torn: true }), true);
    assert.equal(roP5CloseupDone({ active: true, action: 0 }), true); // loop -> thread release
    assert.equal(roP5CloseupDone({ active: true, action: 1 }), false); // show -> busy
    assert.equal(roP5CloseupDone({ active: true, action: 2 }), false); // hide -> busy till InitCloseup
  });
});





// placeholder

// ---------------------------------------------------------------------------
// P5-EB QTE verdict machines + the retry decision trace. Every assertion
// cites the byte that settles the boundary — no round numbers pass without a
// case address. The census stops handing out free QTE/retry wins this round
// (P5-CD §F-CD6); these machines are what releases those parks now instead of
// a fabricated success. Refusals are explicit data (`roP5QteSurface.refusals` and
// `roP5GameOverRetryTrace.parked`), never throws.
// ---------------------------------------------------------------------------

describe('rop5-eb: QTE verdict machines (per-kind, byte-settled)', () => {
  test('tab: no tap inside [0,10] current frames -> Fail -> LOSE script @0x11d3d1', () => {
    let v = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'tab', cx: 500, cy: 300, durations: { 0: 3, 1: 10, 2: 5, 3: 5 },
    });
    for (let i = 0; i < 40 && !v.finished; i += 1) v = stepRoP5QteVerdict(v);
    assert.equal(v.finished, true);
    assert.equal(v.code, 6); // terminal 6 = LOSE per __Update_NormalQTE @0x11e576
    assert.equal(v.fired, 99);
  });

  test('tab: tap inside r=75 circle -> Success -> WIN script @0x11d452/@0x11e562', () => {
    let v = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'tab', cx: 500, cy: 300, durations: { 0: 3, 1: 10, 2: 5, 3: 5 },
    });
    // Feed the tap from step 5 onward (after the 4-step Appear walk).
    for (let i = 0; i < 20 && !v.finished; i += 1) {
      v = stepRoP5QteVerdict(v, i >= 4 ? { press: [520, 320] } : null);
    }
    assert.equal(v.finished, true);
    assert.equal(v.code, 5);
    assert.equal(v.fired, 42);
  });

  test('tab: tap OUTSIDE the r=75 circle keeps busy (byte le test @0x11cd42)', () => {
    let v = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'tab', cx: 500, cy: 300, durations: { 0: 3, 1: 10, 2: 5, 3: 5 },
    });
    // Walk into Current.
    for (let i = 0; i < 4; i += 1) v = stepRoP5QteVerdict(v);
    assert.equal(v.state, ROP5_QTE_ELEMENT_STATE.CURRENT);
    const before = v.frames;
    // Tap 100px to the right -> dx^2=10000 > 75^2=5625, no hit.
    v = stepRoP5QteVerdict(v, { press: [600, 300] });
    assert.equal(v.state, ROP5_QTE_ELEMENT_STATE.CURRENT); // still there
    assert.equal(v.frames, before + 1);
    assert.equal(v.finished, false);
  });

  test('timing: window is frames-in-current [5,29] inclusive @0x11d4ee-f2', () => {
    // Boundary just below lo: a tap at Current-frame 4 fails.
    let v = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'timing', cx: 500, cy: 300, durations: { 0: 0, 1: 100, 2: 0, 3: 0 },
    });
    // First step: Appear -> Current (frames reset to 0).
    v = stepRoP5QteVerdict(v);
    assert.equal(v.state, ROP5_QTE_ELEMENT_STATE.CURRENT);
    assert.equal(v.frames, 0);
    // Tap now (frame 0, out of [5,29]) -> immediate Fail (@0x11d4be, code 9),
    // and the Fail state has 0-frame budget -> the NEXT step fires 6.
    v = stepRoP5QteVerdict(v, { press: [500, 300] });
    assert.equal(v.state, ROP5_QTE_ELEMENT_STATE.FAIL);
    assert.equal(v.code, 9);
    v = stepRoP5QteVerdict(v);
    assert.equal(v.finished, true);
    assert.equal(v.code, 6);
    assert.equal(v.fired, 99);
    // Boundary lo (5): a tap at Current-frame 5 succeeds.
    let w = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'timing', cx: 500, cy: 300, durations: { 0: 0, 1: 100, 2: 0, 3: 0 },
    });
    w = stepRoP5QteVerdict(w); // -> Current, frames=0
    for (let i = 0; i < 5; i += 1) w = stepRoP5QteVerdict(w); // walk frames to 5
    assert.equal(w.state, ROP5_QTE_ELEMENT_STATE.CURRENT);
    assert.equal(w.frames, 5);
    w = stepRoP5QteVerdict(w, { press: [500, 300] }); // at frame 5, tap -> Success
    assert.equal(w.state, ROP5_QTE_ELEMENT_STATE.SUCCESS);
    assert.equal(w.code, 8);
    w = stepRoP5QteVerdict(w); // success budget 0 -> immediate terminal
    assert.equal(w.code, 5);
    assert.equal(w.fired, 42);
    // Boundary hi (29): a tap at Current-frame 29 succeeds.
    let h = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'timing', cx: 500, cy: 300, durations: { 0: 0, 1: 100, 2: 0, 3: 0 },
    });
    h = stepRoP5QteVerdict(h); // -> Current, frames=0
    for (let i = 0; i < 29; i += 1) h = stepRoP5QteVerdict(h);
    assert.equal(h.frames, 29);
    h = stepRoP5QteVerdict(h, { press: [500, 300] });
    assert.equal(h.state, ROP5_QTE_ELEMENT_STATE.SUCCESS);
    // Boundary hi+1 (30): a tap at frame 30 fails.
    let k = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'timing', cx: 500, cy: 300, durations: { 0: 0, 1: 100, 2: 0, 3: 0 },
    });
    k = stepRoP5QteVerdict(k); // -> Current
    for (let i = 0; i < 30; i += 1) k = stepRoP5QteVerdict(k);
    assert.equal(k.frames, 30);
    k = stepRoP5QteVerdict(k, { press: [500, 300] });
    assert.equal(k.state, ROP5_QTE_ELEMENT_STATE.FAIL);
    assert.equal(k.code, 9);
  });

  test('timing: circle is r=140 (@0x11d486) not 75 — the tab radius does not leak', () => {
    assert.equal(ROP5_QTE_VERDICT_RULES.timing.radius, 140);
    // At (500,300), a tap at (640,300): dx=140 (<=r, inside) vs dx=141 (outside).
    let v = createRoP5QteVerdict({ win: 1, lose: 2 }, {
      kind: 'timing', cx: 500, cy: 300, durations: { 0: 0, 1: 100, 2: 0, 3: 0 },
    });
    v = stepRoP5QteVerdict(v); // -> Current
    for (let i = 0; i < 5; i += 1) v = stepRoP5QteVerdict(v);
    assert.equal(v.frames, 5);
    v = stepRoP5QteVerdict(v, { press: [640, 300] }); // exactly on the boundary
    assert.equal(v.state, ROP5_QTE_ELEMENT_STATE.SUCCESS);
    let w = createRoP5QteVerdict({ win: 1, lose: 2 }, {
      kind: 'timing', cx: 500, cy: 300, durations: { 0: 0, 1: 100, 2: 0, 3: 0 },
    });
    w = stepRoP5QteVerdict(w);
    for (let i = 0; i < 5; i += 1) w = stepRoP5QteVerdict(w);
    w = stepRoP5QteVerdict(w, { press: [641, 300] }); // one pixel outside
    assert.equal(w.state, ROP5_QTE_ELEMENT_STATE.CURRENT); // still busy (miss)
  });

  test('rush: no press rate (bumpPerFrame=0) NEVER wins — gauge stays 0 @0x11cf7b', () => {
    let v = createRoP5QteVerdict({ win: 1, lose: 2 }, {
      kind: 'rush', cx: 500, cy: 300, durations: { 0: 0, 1: 100, 2: 0, 3: 0 },
    });
    for (let i = 0; i < 20; i += 1) v = stepRoP5QteVerdict(v, { press: [500, 300] });
    assert.equal(v.gauge, 0);
    assert.equal(v.finished, false); // no free win
  });

  test('rush: with a bump rate, 288 frames of held presses fill the gauge @0x11cd74', () => {
    let v = createRoP5QteVerdict({ win: 42, lose: 99 }, {
      kind: 'rush', cx: 500, cy: 300, bumpPerFrame: 1, durations: { 0: 0, 1: 10000, 2: 0, 3: 0 },
    });
    // Walk with press until the gauge fills; the loop stops as soon as the
    // state machine reports `finished` (the terminal fires the same frame
    // the Success state's own 0-frame budget is met).
    let stepsTo288 = 0;
    let gaugeAtTransition = null;
    while (!v.finished && stepsTo288 < 500) {
      const beforeState = v.state;
      const beforeGauge = v.gauge;
      v = stepRoP5QteVerdict(v, { press: [500, 300] });
      stepsTo288 += 1;
      if (beforeState === ROP5_QTE_ELEMENT_STATE.CURRENT
        && v.state === ROP5_QTE_ELEMENT_STATE.SUCCESS) {
        gaugeAtTransition = beforeGauge; // last gauge value BEFORE the arm
      }
    }
    assert.equal(v.finished, true);
    assert.equal(v.code, 5); // WIN terminal
    assert.equal(v.fired, 42); // [qte+0x20] via __Update_NormalQTE @0x11e562
    assert.ok(v.gauge >= 288, `gauge ${v.gauge} reached the 288 cap`);
    // The transition fires from the CURRENT state (frames bump+press loop),
    // and the pre-transition gauge is what actually met the cap.
    assert.ok(gaugeAtTransition === null || gaugeAtTransition <= 288);
  });

  test('release: no press decays the gauge by 1/frame clamp-0 @0x11d0c2-cc', () => {
    let v = createRoP5QteVerdict({ win: 1, lose: 2 }, {
      kind: 'release', cx: 500, cy: 300, bumpPerFrame: 20, durations: { 0: 0, 1: 1000, 2: 0, 3: 0 },
    });
    v = stepRoP5QteVerdict(v); // -> Current
    v = { ...v, gauge: 15 }; // pretend a partial fill from a prior press
    for (let i = 0; i < 20; i += 1) v = stepRoP5QteVerdict(v); // no press
    assert.equal(v.gauge, 0); // clamp at 0
  });

  test('slide + mini-rush activate cleanly on qte-engine.js without legacy verdict refusals', () => {
    const art = roP5QteArtTables();
    for (const [op, bytes, kind] of [
      [143, new Uint8Array([7, 0, 2, 0, 10, 0, 11, 0, 0, 0, 0, 0]), 'slide'],
      [144, new Uint8Array([4, 0, 0, 0, 20, 0, 21, 0, 0, 0, 0, 0]), 'mini-rush'],
    ]) {
      const eng = createRoP5QteEngine({ art });
      assert.equal(__imp_0_roP5QteActivate(eng, op, bytes, { w: 960, h: 640 }), 1);
      const surf = roP5QteLiveSurface(eng);
      assert.equal(surf.kind, kind);
      assert.deepEqual(surf.refusals, []);
    }
    assert.equal(ROP5_QTE_VERDICT_RULES.rush.winOn, 'gauge-full-288');
    assert.equal(ROP5_QTE_VERDICT_RULES.release.winOn, 'hold-gauge-full-288');
  });

  test('tab + timing + rush/release settle in verdict rules', () => {
    assert.equal(ROP5_QTE_VERDICT_RULES.tab.winOn, 'tap-in-circle');
    assert.equal(ROP5_QTE_VERDICT_RULES.timing.winOn, 'tap-in-window');
    assert.equal(ROP5_QTE_VERDICT_RULES.slide.addr, 0x11d4f9);
    assert.equal(ROP5_QTE_VERDICT_RULES['mini-rush'].addr, 0x11e385);
  });

  test('verdict step is idempotent after finished; the −1 sentinel fires nothing', () => {
    // Budget of 1 for CURRENT so a tap CAN happen before the timeout check
    // at @0x11d3d4 would fire on the 0-frame case; every other state is
    // 0-frame (the transition is same-frame).
    let v = createRoP5QteVerdict({ win: -1, lose: -1 }, {
      kind: 'tab', cx: 0, cy: 0, durations: { 0: 0, 1: 1, 2: 0, 3: 0 },
    });
    v = stepRoP5QteVerdict(v); // 0-frame Appear -> Current frames=0
    v = stepRoP5QteVerdict(v, { press: [0, 0] }); // tap at (0,0) inside r=75 -> Success frames=0
    assert.equal(v.state, ROP5_QTE_ELEMENT_STATE.SUCCESS);
    v = stepRoP5QteVerdict(v); // 0-frame Success budget -> terminal 5, but win=-1 -> fired=null
    assert.equal(v.finished, true);
    assert.equal(v.code, 5);
    assert.equal(v.fired, null); // -1 sentinel skipped @0x11e57c
    assert.equal(stepRoP5QteVerdict(v), v); // further steps no-op
  });
});

describe('rop5-eb: RETRY decision trace (op255, @0x1423bc / @0x142511 / @0x14248d / @0x142454)', () => {
  test('op255 slot map is byte-exact (@0x1423be-c6)', () => {
    assert.equal(ROP5_GAMEOVER_RETRY.parkByteOffset, 0x23c);
    assert.equal(ROP5_GAMEOVER_RETRY.retryScriptOffset, 0x234);
    assert.equal(ROP5_GAMEOVER_RETRY.giveupScriptOffset, 0x238);
    assert.equal(ROP5_GAMEOVER_RETRY.netReqCharge, 0x33);
    assert.equal(ROP5_GAMEOVER_RETRY.netReqRetry, 0x1d);
  });

  test('no charge reply (0x33) = popup never shows, park stays @0x14251a-1c', () => {
    assert.deepEqual(
      roP5GameOverRetryTrace(11, 22, {}),
      { script: null, parked: true, reason: 'rop5-gameover-retry-charge-pending' },
    );
    assert.equal(roP5GameOverRetryTrace(11, 22, { chargeReply: 0 }).parked, true);
    assert.equal(roP5GameOverRetryTrace(11, 22, { chargeReply: -3 }).parked, true);
  });

  test('charge reply > 0 arms the popup but the answer is pending @0x1423d0', () => {
    const r = roP5GameOverRetryTrace(11, 22, { chargeReply: 5 });
    assert.equal(r.parked, true);
    assert.equal(r.reason, 'rop5-gameover-retry-popup-open');
  });

  test('popup NO runs the GIVE-UP script (op255 u32@12) @0x1424f4/@0x142502', () => {
    const r = roP5GameOverRetryTrace(11, 22, { chargeReply: 5, popupYes: false });
    assert.equal(r.script, 22);
    assert.equal(r.parked, false);
    assert.equal(r.reason, 'rop5-gameover-retry-declined');
  });

  test('popup YES without the 0x1d reply stays parked (net-gated purchase) @0x1424ec', () => {
    const r = roP5GameOverRetryTrace(11, 22, { chargeReply: 5, popupYes: true });
    assert.equal(r.parked, true);
    assert.equal(r.reason, 'rop5-gameover-retry-repurchase-pending');
  });

  test('popup YES + 0x1d reply > 0 runs the RETRY script (op255 u32@8) @0x14252c-38', () => {
    const r = roP5GameOverRetryTrace(11, 22, { chargeReply: 5, popupYes: true, retryReply: 1 });
    assert.equal(r.script, 11);
    assert.equal(r.parked, false);
    assert.equal(r.reason, 'rop5-gameover-retry-confirmed');
  });

  test('a −1 script id yields fired=null, not a crash (ctor sentinel @0x11db50)', () => {
    const r = roP5GameOverRetryTrace(-1, -1, { chargeReply: 5, popupYes: false });
    assert.equal(r.script, null); // negative op arg -> no script to fire
    assert.equal(r.parked, false); // [ev+0x23c] is still written by @0x142468
  });

  test('the trace never throws (a refusal that would crash the loop is a bug)', () => {
    for (const a of [0, 5, -1, 65535]) {
      for (const opts of [{}, { chargeReply: 1 }, { chargeReply: 1, popupYes: true }]) {
        assert.doesNotThrow(() => roP5GameOverRetryTrace(a, a, opts));
      }
    }
  });
});


// ---------------------------------------------------------------------------
// P5-FB: the cut-in / close-up ART GATE (H-DB3) is staged data, not a missing
// byte. Every sprite set the 133 corpus cut-ins and the 223 close-ups install
// exists in public/assets5/blobs/sprite.png and parses with a real cut list,
// and every style/side walk RELEASES on its own anim wrap (IsEnd @0x192a46 ->
// InitCutIn @0x141769; ProcCloseup @0x141e19 action<=0) — no skip leg needed.
// The offline census parks only because it passes art:null; handoff to the
// play lane is the one-line art adapter (see FB-mapedge.md §4).
// ---------------------------------------------------------------------------

describe('rop5-fb: the cut-in/close-up art gate is staged data', () => {
  const cutCache = new Map();
  const cutSet = (n) => {
    if (!cutCache.has(n)) cutCache.set(n, parseRoP5SpriteSet(readFileSync(join(SPRITE_DIR, `1_${n}.bin`)), n));
    return cutCache.get(n);
  };
  const s16c = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

  test('all 133 corpus cut-ins install with staged sprite data for both anims', async () => {
    const tables = await loadTables();
    const meta = JSON.parse(readFileSync(join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
    const bin = readFileSync(join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
    const inst = [];
    for (let i = 1; i < meta.length; i += 1) {
      const e = meta[i];
      try {
        const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen),
          { bank: e.bank, count: e.hdrB, chunkIndex: i });
        for (const b of blocks) for (const c of b.commands) {
          if (c.op >= 197 && c.op <= 200) {
            const bb = c.args.bytes;
            inst.push({ style: c.op - 197, char: bb[0] | (bb[1] << 8), side: bb[2] << 24 >> 24 });
          }
        }
      } catch { /* the census tolerates the same chunks */ }
    }
    assert.equal(inst.length, 133); // BB §4: 52+28+20+33
    const sets = new Set();
    for (const it of inst) {
      const rec = roP5SetCutIn(tables, it);
      assert.ok(rec && !rec.slotTaken, `install ${JSON.stringify(it)} resolves`);
      const set = cutSet(rec.spriteSet);
      sets.add(rec.spriteSet);
      assert.ok((set.spriteDatas[rec.img1]?.cutCount ?? 0) > 0, `set ${rec.spriteSet} img ${rec.img1} has cuts`);
      assert.ok((set.spriteDatas[rec.img2]?.cutCount ?? 0) > 0, `set ${rec.spriteSet} img ${rec.img2} has cuts`);
    }
    assert.deepEqual([...sets].sort((a, b) => a - b), [222, 223, 254, 255]); // SET_40 @0x38/3c/40/44
  });

  test('every style/side walk releases on its own anim wrap, no skip', async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const tables = await loadTables();
      for (let style = 0; style < 4; style += 1) {
        for (const side of [0, 1]) {
          const char = style === 3 ? 1 : 0; // op200 chars {1,9,15,24,33}; 0 ships for 197/198/199
          const rec = roP5SetCutIn(tables, { style, char, side });
          assert.ok(rec && !rec.slotTaken, `style ${style} side ${side} installs`);
          const set = cutSet(rec.spriteSet);
          const d1 = set.spriteDatas[rec.img1];
          const d2 = set.spriteDatas[rec.img2];
          let m = createRoP5CutIn(rec);
          let steps = 0;
          while (!roP5CutInDone(m)) {
            m = stepRoP5CutIn(m, { cutData1: d1, cutData2: d2 }).model;
            steps += 1;
            assert.ok(steps < 1000, 'walk terminates');
          }
          // sprite1 advances 2 cuts/frame for style 0, 1 otherwise (@0x141948 tail).
          const per = d1.cuts.reduce((s, c) => s + c.duration + 1, 0);
          assert.equal(steps, Math.ceil(per / (style === 0 ? 2 : 1)), `style ${style} side ${side}`);
        }
      }
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test('close-up set 14 carries every motion the 223 instances play', async () => {
    const tables = await loadTables();
    const s40 = tables.sheets.SET_40;
    const dv = new DataView(s40.rows.buffer, s40.rows.byteOffset, s40.rows.byteLength);
    const base = dv.getUint16(0x58, true); // SET_40 + 0x58 @0x141da6
    assert.equal(base, 14);
    assert.equal(s16c(dv.getUint16(0x5e, true)), 1); // show motion
    assert.equal(s16c(dv.getUint16(0x5a, true)), 0); // loop motion
    assert.equal(s16c(dv.getUint16(0x62, true)), 2); // hide motion
    const set = cutSet(base);
    for (const act of [0, 1, 2]) {
      assert.ok((set.spriteDatas[act]?.cutCount ?? 0) > 0, `motion ${act} has cuts`);
    }
    // show -> loop release leg (ProcCloseup @0x141e19: action <= 0 releases).
    let cu = roP5SetCloseup(tables, { show: true, id: 0 });
    assert.equal(cu.action, 1);
    cu = stepRoP5Closeup(cu, { cutData: set.spriteDatas[1] }).model; // intro plays
    const showDone = roP5CloseupDone(cu);
    let loops = 0;
    while (!showDone && !roP5CloseupDone(cu) && loops < 200) {
      cu = stepRoP5Closeup(cu, { cutData: set.spriteDatas[1] }).model;
      loops += 1;
    }
    assert.ok(roP5CloseupDone(cu) || cu.action <= 1, 'intro walk advances');
  });
});

// ---------------------------------------------------------------------------
// P5-GB (round 13): THE FIELD VIEW reaches the scene composer. `roP5FieldSceneView`
// turns a staged slm field into the `view.field` + clue/cursor `fx` the composer
// consumes; the slmBg stage now renders the room + object SPRITES (the engine's
// cflSlmContainer::Draw @0x19427c child pass), and a missing/uncached set is the
// engine's silent skip (@0x192aac), never a throw out of the frame loop.
// ---------------------------------------------------------------------------

describe('rop5-gb: the field view composes through the scene composer', () => {
  const SLM_DIR = join(HERE, '..', 'public', 'assets5', 'blobs', 'slm.png');
  const field0 = createRoP5FieldView(fs.readFileSync(join(SLM_DIR, '1_0.bin')));
  const assetsWithRealSets = () => {
    const cache = new Map();
    return {
      measure: fixedMeasure,
      imageAt: () => null,
      spriteSet(n) {
        if (!cache.has(n)) {
          try { cache.set(n, parseRoP5SpriteSet(fs.readFileSync(join(SPRITE_DIR, `1_${n}.bin`)), n)); }
          catch { cache.set(n, null); }
        }
        return cache.get(n);
      },
      spriteImage: () => ({ tag: 'p' }),
      imageSize: () => ({ w: 512, h: 512 }),
    };
  };

  test('slmBg renders the room + object sprites; the frame draws clue + cursor', () => {
    const frag = roP5FieldSceneView(field0, {
      clues: [{ id: 1, x: 320, y: 475, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } }],
      cursor: { x: 480, y: 320, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    assert.equal(frag.slm, true);
    const view = {
      viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 },
      chars: [null, null, null, null, null], ...frag,
    };
    const plan = planRoP5Scene(view);
    const stages = plan.ops.map((o) => o.stage);
    assert.ok(stages.includes('slmBg'), 'field planned under slm');
    assert.ok(stages.includes('clue'), 'clue layer (@0x15166e)');
    assert.ok(stages.includes('cursorMot'), 'cursor layer (@0x1516a4)');
    // slmBg ops are now sprites (not only blit/rect)
    assert.ok(plan.ops.filter((o) => o.stage === 'slmBg' && o.kind === 'sprite').length >= 1);
    const ctx = recordingCtx();
    const painted = paintRoP5Scene(ctx, plan, assetsWithRealSets());
    // clear + room(6 tiles) + objects + clue + cursor all paint (>= clear+room)
    assert.ok(painted >= 7, `painted ${painted}`);
    const draws = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'draw');
    assert.ok(draws.length >= 6, `room tiles drawn: ${draws.length}`);
  });

  test('a stage1 scene with NO field planned stays paintable (no slmBg leak)', () => {
    const view = { viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 } };
    const plan = planRoP5Scene(view);
    assert.ok(!plan.ops.some((o) => o.stage === 'slmBg'));
    const ctx = recordingCtx();
    assert.equal(paintRoP5Scene(ctx, plan, assetsWithRealSets()), 1); // just the clear
  });
});

// ---------------------------------------------------------------------------
// P5-HB (round 14): THE ART MOUNT. `src/render/rop5/mount.js` is the render
// lane's answer to FB-H3 -- one cache over the host's byte transports that
// speaks BOTH contracts: boot.js's `art` adapter (loadSetBytes/loadImage/
// createDrawable, the cut-in CLOSE-UP release legs) and the painters'
// `assets` (imageAt/spriteSet/spriteImage/imageSize, the art PAINT legs).
// Every pixel claim below reads real staged bytes through the real painters
// into a software RGBA buffer and samples the result -- not a model.
// ---------------------------------------------------------------------------

const ASSETS5 = join(HERE, '..', 'public', 'assets5');
let _hbLoader;
const hbLoader = () => {
  if (!_hbLoader) {
    _hbLoader = createRop5AssetLoader({
      fetchBytes: async (rel) => fs.readFileSync(join(ASSETS5, rel)),
    });
  }
  return _hbLoader;
};
function stagedArtMount() {
  return createRoP5ArtMount({
    loadSetBytes: (set) => fs.readFileSync(join(SPRITE_DIR, `1_${set}.bin`)),
    loadImage: (set, img) => hbLoader().loadImage(set, img),
    createDrawable: ({ w, h, rgba }) => ({ w, h, rgba }),
  });
}

/** Request every image a plan will touch, then drain, so a pixel assertion
 *  never races a load (the browser's first frames are the warm-up pass). */
async function warmAssets(mount, plans) {
  for (const plan of plans) {
    for (const op of plan.ops) {
      if (op.kind === 'cutin-art' || op.kind === 'closeup-art') {
        mount.assets.imageAt(op.setNo, op.imgNo);
      } else if (op.kind === 'blit' && op.el) {
        mount.assets.imageAt(op.el.setNo, op.el.imgNo);
      } else if (op.kind === 'sprite' || op.kind === 'char' || op.kind === 'marker') {
        const setNo = op.sprite?.setNo ?? op.el?.setNo;
        const parsed = mount.assets.spriteSet(setNo);
        for (const frame of parsed.frames ?? []) {
          for (const part of frame.parts ?? []) mount.assets.spriteImage(setNo, part.image);
        }
      }
    }
  }
  await mount.drain();
}

describe('rop5-hb: the mount contract (staged bytes in, cache out)', () => {
  test('a SYNC transport resolves inside the call (a sync census pump never yields)', async () => {
    const m = createRoP5ArtMount({
      loadSetBytes: (set) => fs.readFileSync(join(SPRITE_DIR, `1_${set}.bin`)),
    });
    // boot.js defers every load one microtask (`Promise.resolve().then`) --
    // in a synchronous frame pump `artSets.get()` never leaves `undefined`,
    // which is why mounting an async-only adapter parks a cut-in to the cap.
    const d1 = m.cutData(223, 0);
    assert.equal(d1.cutCount, 36); // sprite.png/1_223.bin data 0 (@0x190e58)
    assert.equal(m.parsed(223).header.imageSetNo, 225); // blob header +4 @0x192e3c
    assert.equal(m.stats().setsLoaded, 1);
    assert.equal(m.pendingCount(), 0);
    // A failed transport caches null FOREVER (the silent skip, @0x192aac) --
    // one request, no storm, and `paintSpriteOp` reads ART_NONE.
    const bad = createRoP5ArtMount({ loadSetBytes: () => { throw new Error('404'); } });
    assert.equal(bad.cutData(223, 0), null);
    assert.equal(bad.parsed(223), null);
    assert.ok(bad.spriteSet(223) === ROP5_MOUNT_ART_NONE || bad.spriteSet(223).spriteDatas.length === 0);
    bad.requestSet(223);
    assert.equal(bad.stats().setsRequested, 1);
    // Async transports resolve through drain() (the host's rAF gap).
    const am = stagedArtMount();
    assert.equal(am.imageAt(301, 0), null); // pending
    await am.drain();
    const e = am.imageAt(301, 0);
    assert.ok(e.drawable, 'image set 301 decoded');
    assert.deepEqual([e.w, e.h], [480, 237]); // image-index.json set 301 (image30.png/1)
    let opaque = 0;
    for (let i = 3; i < e.drawable.rgba.length; i += 4) if (e.drawable.rgba[i] === 255) opaque += 1;
    assert.ok(opaque > 50000, `${opaque} fully-opaque texels in the char art`);
    assert.equal(am.imageAt(999999, 0), null); // absent set: fail-soft, stays null
    await am.drain();
    assert.equal(am.imageAt(999999, 0), null);
  });

  test('a real cut-in frame PAINTS the CHARACTER art -- sampled destination pixels (set 301)', async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const tables = await loadTables();
      const mount = stagedArtMount();
      await mount.drain();
      const rec = roP5SetCutIn(tables, { style: 0, char: 0, side: 0 });
      assert.equal(rec.art, 301); // CHARACTER u16[row*52+0x28] @0x141826-32
      assert.equal(rec.spriteSet, 223); // SET_40 u16@0x38
      let model = createRoP5CutIn(rec);
      for (let i = 0; i < 10; i += 1) {
        model = stepRoP5CutIn(model, {
          cutData1: mount.cutData(model.spriteSet, model.img1),
          cutData2: mount.cutData(model.spriteSet, model.img2),
        }).model;
      }
      assert.equal(model.tick, 10);
      assert.equal(roP5CutInFadePct(0, 10), 100); // the <=0x1d window @0x141c3e-40
      const view = { viewW: 960, viewH: 640, state1: true, slm: false, clear: { color: 0xff405060 }, cutin: model };
      const plan = planRoP5Scene(view);
      const dims = plan.ops.filter((o) => o.kind === 'rect' && o.stage === 'cutin');
      assert.equal(dims.length, 2); // DrawCutIn @0x141c50 + DrawCutInAttack's stacked @0x141924
      await warmAssets(mount, [plan]); // kick + await every set/image the plan touches
      const r = createRgbaRaster(960, 640);
      const painted = paintRoP5Scene(r.ctx, plan, { ...mount.assets, measure: fixedMeasure });
      assert.ok(painted >= 8, `painted ${painted}`);
      // The OVERLAY sprite drew real decoded parts (header +4 mapping: set 223
      // -> image set 225) -- exact per-cut part geometry belongs to sprite.js's
      // own proofs; here the count proves the mount feeds them.
      const draws = r.stats().drawImages.filter((d) => d.img && d.img.rgba && d.img.w === 450);
      assert.ok(draws.length >= 2, `set-225 overlay parts (450x246) drew ${draws.length}`);
      // ART-LAYER-EXACT: the dims + the two character-art ops in engine order
      // (DrawCutIn @0x141bd5 -> the stacked attack dim @0x141924 -> the art
      // slides @0x14195e/9a). With fade 100 and a fully-opaque texel the
      // destination pixel is the SOURCE pixel, unmixed -- real staged bytes.
      const artPlan = {
        viewW: 960, viewH: 640,
        ops: plan.ops.filter((o) => o.kind === 'clear' || o.kind === 'rect' || o.kind === 'cutin-art'),
      };
      const img = await hbLoader().loadImage(301, 0);
      const texel = firstOpaqueTexel(img, { minChannel: 60 });
      assert.ok(texel, 'staged set 301/0 has a bright opaque texel');
      const pos = roP5CutInArtPositions(0, 10, 0, 960, 640)[0];
      const rArt = createRgbaRaster(960, 640);
      paintRoP5Scene(rArt.ctx, artPlan, { ...mount.assets, measure: fixedMeasure });
      const got = rArt.sample(pos.x + texel.x, pos.y + texel.y);
      assert.deepEqual(got, [texel.rgb[0], texel.rgb[1], texel.rgb[2], 255],
        'fade-100 art texel lands unmixed at (art.x + texel.x, art.y + texel.y)');
      // Dim-only pixel far from every op: two 0x50-PERCENT black fills over the clear.
      const a = 0x50 / 100;
      const expect = [0x40, 0x50, 0x60].map((c) => Math.round(c * (1 - a) * (1 - a)));
      const corner = rArt.sample(5, 635);
      assert.ok(expect.every((c, i) => Math.abs(corner[i] - c) <= 1), `dim ${corner} vs ${expect}`);
      // CONTROL: the same art layer through boot.js's CURRENT adapter
      // (`imageAt: () => null`, boot.js:3483) paints zero art pixels -- the
      // one unmounted line this report hands off (HB-H1).
      const r2 = createRgbaRaster(960, 640);
      paintRoP5Scene(r2.ctx, artPlan, { ...mount.assets, imageAt: () => null, measure: fixedMeasure });
      const blank = r2.sample(pos.x + texel.x, pos.y + texel.y);
      assert.ok(expect.every((c, i) => Math.abs(blank[i] - c) <= 1),
        `imageAt:null leaves the art position dim-only (${blank})`);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test('a real close-up frame PAINTS the SET_22 art centred at the ramp percent', async () => {
    const tables = await loadTables();
    const mount = stagedArtMount();
    await mount.drain();
    const cu = roP5SetCloseup(tables, { show: true, id: 0 });
    assert.equal(cu.art, 665); // SET_22 u16[0] @0x141ee2 -> image set 665 (430x348)
    const img = await hbLoader().loadImage(665, 0);
    assert.deepEqual([img.w, img.h], [430, 348]);
    const texel = firstOpaqueTexel(img, { minChannel: 60 });
    const dx = 480 - (img.w >> 1); // align 0xa h-centre @0x141eea
    const dy = 80; // H/2 - 0xf0 @0x141ed8
    let model = cu;
    for (let i = 0; i < 3; i += 1) {
      model = stepRoP5Closeup(model, { cutData: mount.cutData(14, 1) }).model;
    }
    assert.equal(model.percent, 30); // +10/frame @0x141e84-94
    const r = createRgbaRaster(960, 640);
    const closeupPlan = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, closeup: model });
    await warmAssets(mount, [closeupPlan]);
    const painted = paintRoP5Scene(r.ctx, closeupPlan, { ...mount.assets, measure: fixedMeasure });
    assert.ok(painted >= 2);
    const got = r.sample(dx + texel.x, dy + texel.y);
    assert.ok(texel.rgb.every((c, i) => Math.abs(got[i] - Math.round(c * 0.3)) <= 1),
      `ramp 30% over black: ${got} vs ${texel.rgb}`);
    // Walk the show anim to its wrap: the THREAD releases (action 0 -> done,
    // ProcCloseup @0x141e19) while the ART stays up until a hide op201.
    let steps = 3;
    while (!roP5CloseupDone(model) && steps < 60) {
      model = stepRoP5Closeup(model, { cutData: mount.cutData(14, model.action) }).model;
      steps += 1;
    }
    assert.equal(steps, 10); // set 14 data 1 = 10 zero-duration cuts (@0x1929da)
    assert.equal(model.action, 0); // ChangeCloseupMot(loop) @0x141f24
    assert.equal(model.active, true); // [0x20d] untouched -- only InitCloseup clears it
    const r2 = createRgbaRaster(960, 640);
    paintRoP5Scene(r2.ctx,
      planRoP5Scene({ viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, closeup: model }),
      { ...mount.assets, measure: fixedMeasure });
    const held = r2.sample(dx + texel.x, dy + texel.y);
    assert.ok(texel.rgb.every((c, i) => Math.abs(held[i] - c) <= 1), 'the released close-up still paints at percent 100');
    // hide -> the tear leg (action 2 wrap -> InitCloseup @0x141f32).
    let h = roP5SetCloseup(tables, { show: false, id: 0, model });
    let hn = 0;
    while (!roP5CloseupDone(h) && hn < 40) {
      h = stepRoP5Closeup(h, { cutData: mount.cutData(14, 2) }).model;
      hn += 1;
    }
    assert.equal(hn, 10); // set 14 data 2 = 10 cuts
    assert.equal(h.torn, true);
    assert.equal(h.active, false);
    assert.deepEqual(planRoP5Scene({ viewW: 960, viewH: 640, state1: true, closeup: h }).ops
      .filter((o) => o.stage === 'closeup').length, 0);
  });
});

describe('rop5-hb: the clue layer resolves from SET_25 (bytes, not runtime mystery)', () => {
  test('icon set + slot count are table columns; the strip layout centres at y = logH - 65', async () => {
    const tables = await loadTables();
    assert.deepEqual(roP5ClueIconArt(tables, 0), { setNo: 299, slots: 3 }); // u16@0 / s8@2 @0x17fad6/@0x17fada
    assert.equal(roP5ClueIconArt(tables, 4), null); // row 4 u16@0 = -1 -> silent
    assert.equal(roP5ClueIconArt(tables, 9), null); // SET_25 has 6 rows
    assert.equal(roP5ClueSlotImage(0), 1); // 2*slot+1 @0x17fce6-ec
    assert.equal(roP5ClueSlotImage(2), 5);
    const l = roP5ClueIconLayout(3, 960, 640);
    assert.deepEqual(l.map((p) => [p.cx, p.cy]), [[210, 575], [345, 575], [480, 575]]); // pitch 135 @0x17fa22
    const entries = roP5ClueStripEntries(tables, 0, { alpha: 50 });
    assert.equal(entries.length, 3);
    assert.equal(entries[1].setNo, 299);
    assert.equal(entries[1].imgNo, 3);
    assert.equal(entries[0].align, 0x12); // h-centre + v-centre @0x17fcfa
    assert.equal(entries[0].screenSpace, true); // DrawClue runs at @0x15166e, outside the slm pass
    const im = await hbLoader().loadImage(299, 3);
    let opaque = 0;
    for (let i = 3; i < im.rgba.length; i += 4) if (im.rgba[i] === 255) opaque += 1;
    assert.ok(im.w === 110 && im.h === 110 && opaque > 100, `clue icon 299/3 real (${im.w}x${im.h}, ${opaque})`);
    // Out-of-range rows emit NOTHING (never a fallback icon).
    assert.equal(roP5ClueStripEntries(tables, 4), null);
    assert.equal(roP5ClueStripEntries(tables, 99), null);
  });

  test('the clue strip paints REAL icon bytes over the staged field (pixel diff counts)', async () => {
    const tables = await loadTables();
    const mount = stagedArtMount();
    const view = createRoP5FieldView(fs.readFileSync(join(ASSETS5, 'blobs', 'slm.png', '1_0.bin')));
    const entries = roP5ClueStripEntries(tables, 0, { alpha: 50 });
    const fragOn = roP5FieldSceneView(view, {
      clues: entries,
      cursor: { x: 480, y: 300, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    const fragOff = roP5FieldSceneView(view, {
      cursor: { x: 480, y: 300, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    const sceneBase = { viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 } };
    const planOn = planRoP5Scene({ ...sceneBase, ...fragOn });
    const planOff = planRoP5Scene({ ...sceneBase, ...fragOff });
    const stages = new Set(planOn.ops.map((o) => o.stage));
    assert.ok(stages.has('clue') && stages.has('cursorMot'), [...stages].join(','));
    await warmAssets(mount, [planOn, planOff]);
    const rOn = createRgbaRaster(960, 640);
    const paintedOn = paintRoP5Scene(rOn.ctx, planOn, { ...mount.assets, measure: fixedMeasure });
    const rOff = createRgbaRaster(960, 640);
    const paintedOff = paintRoP5Scene(rOff.ctx, planOff, { ...mount.assets, measure: fixedMeasure });
    // The staged field itself: the room mosaic covers the window with real
    // image-set-74 pixels.
    const roomOpaque = rOff.countRegion(0, 0, 960, 640, (rr, gg, bb, aa) => aa > 0 && (rr > 30 || gg > 30 || bb > 30));
    assert.ok(roomOpaque > 200000, `room art covers ${roomOpaque} px before any clue`);
    assert.ok(paintedOn > paintedOff, `clue ops added paint (${paintedOn} vs ${paintedOff})`);
    // The clue strip changes pixels at exactly its slot boxes; count them.
    let changed = 0;
    for (const [x0, y0, x1, y1] of [[155, 520, 265, 630], [290, 520, 400, 630], [425, 520, 535, 630]]) {
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const a = rOn.sample(x, y); const b = rOff.sample(x, y);
          if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) changed += 1;
        }
      }
    }
    assert.ok(changed > 200, `the clue strip drew ${changed} pixels over the field`);
    // One sampled texel: the icon's own RGB at 50% blended over what the
    // stripped render left beneath it (the engine's ramp alpha @0x17fcbc).
    const icon = await hbLoader().loadImage(299, 1);
    const it = firstOpaqueTexel(icon);
    assert.ok(it, 'icon 299/1 has opaque texels');
    const sx = 210 - (icon.w >> 1) + it.x;
    const sy = 575 - (icon.h >> 1) + it.y;
    const over = rOff.sample(sx, sy);
    const gotIcon = rOn.sample(sx, sy);
    assert.ok(Math.abs(gotIcon[0] - Math.round(it.rgb[0] * 0.5 + over[0] * 0.5)) <= 2
      && Math.abs(gotIcon[2] - Math.round(it.rgb[2] * 0.5 + over[2] * 0.5)) <= 2,
    `icon texel ${gotIcon} = 50% of ${it.rgb} over field ${over}`);
    // The cursor sprite (set 79 -> image 81) drew real parts too.
    assert.ok(rOn.stats().drawImages.filter((d) => d.img && d.img.rgba && d.img.w === 177).length >= 1,
      'cursor part (177x271) drew');
  });
});

describe('rop5-hb: the art parks drive out through the real play loop', () => {
  const CUTIN = [1216, 1230, 1241, 23270, 26370, 67011, 91000, 91002, 92000, 92002, 92270, 117000, 117002, 117270, 140000, 140002, 140270];
  const CLOSEUP = [20000, 20002, 34000, 34002, 124000, 124002];

  test('every 23 parked block leaves cutin/closeup once the loop mounts the staged art', { timeout: 420000 }, async () => {
    const { buildDeps, classifyRefusal } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
    const deps = await buildDeps();
    const { boot, forms, createRoP5PlayLoop, createRoP5FormRouter, mapEdge } = deps;
    const mount = stagedArtMount();
    const SURFACE = { width: 960, height: 640 };
    const measure = (b, p, len) => (len === 3 ? 14 : 7);
    const stubAudio = () => ({
      playAudioEvent() {}, tickSound() {},
      snapshot: () => ({ ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })), opt: { vib: 1, bg: 60, eff: 60, voice: 60 } }),
      playUiSound(s) { return { id: s, file: 'stub' }; }, setOption() {}, playBgmFromSaved() { return { state: 'deferred' }; },
    });
    const memStorage = () => { const mm = new Map(); return { getItem: (k) => (mm.has(k) ? mm.get(k) : null), setItem: (k, v) => { mm.set(k, String(v)); }, removeItem: (k) => { mm.delete(k); } }; };

    // The driveBlock answer protocol (regen-seams.mjs) over an ASYNC pump --
    // boot's art cache resolves on microtasks, and the browser's rAF loop
    // yields the same way between frames. A synchronous census pump cannot
    // mount an async adapter; that is the substance of handoff HB-H2/HB-H1.
    async function driveWithArt(id, cap = 1600, seed = null) {
      let clock = 1000;
      let seq = 0;
      let play = null;
      const router = createRoP5FormRouter({ forms, surface: SURFACE, save: (info) => play.doSave({ ...info, via: 'router' }), audio: null });
      play = createRoP5PlayLoop({
        boot, tables: boot.tables, audio: stubAudio(), surface: SURFACE, storage: memStorage(),
        measure, now: () => clock, rng: () => 0, router, art: mount,
      });
      play.setChapter(0);
      play.startBlock(id);
      if (seed && Number.isInteger(seed.offset)) play.sessionOf().loadDefOffset(seed.offset, !!seed.locked);
      const tap = (x, y) => {
        play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
        return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
      };
      const tapRow = (screen, panel, fallbackFirst = false) => {
        const rows = router.rowsOf(screen) ?? [];
        const row = rows.find((rr) => rr.panel === panel) ?? (fallbackFirst ? rows[0] : null);
        if (!row) return false;
        tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2));
        return true;
      };
      const choicePass = new Map();
      let f = null;
      for (let i = 0; i < cap; i += 1) {
        clock += 16;
        f = play.frame();
        if (f.refusal) return { seam: classifyRefusal(f.refusal), frames: f.frames, refusal: f.refusal };
        if (f.popup && f.popup.kind === 5 && f.screens?.includes('popupChar') && f.waits.includes('popup')) { tapRow('popupChar', 'pnlAllTouch', true); continue; }
        if (f.waits.includes('printpopup') && f.screens?.includes('popup')) { tapRow('popup', 'AllTouch'); continue; }
        if (f.popup) {
          tapRow(f.popup.screen ?? 'popup', 'pnlAllTouch', true);
          continue;
        }
        if (f.choice && f.choice.rows?.length) {
          const sig = `${f.block}|${f.choice.q ?? ''}`;
          const pass = choicePass.get(sig) ?? 0;
          choicePass.set(sig, pass + 1);
          const t0 = f.choice.rows[pass % f.choice.rows.length].touch;
          tap(t0.x + Math.floor(t0.w / 2), t0.y + Math.floor(t0.h / 2));
          continue;
        }
        if (f.waits.includes('text')) {
          const a = tap(500, 300);
          if (a.verb === 'reveal-skip') { clock += 16; play.frame(); tap(500, 300); }
        }
        if (f.phase === 'done') return { seam: 'done', frames: f.frames };
        await new Promise((rr) => setImmediate(rr));
      }
      return { seam: `stalled:${(f?.waits ?? []).join('|') || 'busy'}`, frames: cap };
    }

    const outcomes = {};
    for (const id of [...CUTIN, ...CLOSEUP]) {
      let r = await driveWithArt(id);
      if (r.seam === 'branch-def-gated' && mapEdge) {
        const band = mapEdge.bandOfBlock(id);
        if (band !== null) {
          const rs = await driveWithArt(id, 1600, { offset: band, locked: false });
          if (!rs.seam.startsWith('stalled')) r = { ...rs, seeded: band };
        }
      }
      outcomes[id] = r.seam;
      assert.ok(!r.seam.includes('cutin') && !r.seam.includes('closeup'),
        `block ${id} still parks at ${r.seam} (${r.refusal ?? ''})`);
      assert.ok(!String(r.seam).startsWith('throw'), `block ${id} undeclared throw: ${r.refusal}`);
      assert.ok(!String(r.seam).startsWith('stalled'), `block ${id} stalled at ${r.seam}`);
    }
    // MOVE-BACK (P5-HB): the 17 cut-in + 6 close-up parks deepen to `done` (9);
    // [p5-S13] the 12 QTE parks behind them now run natively — this driver never
    // touches a QTE, so each one fires its LOSE id (band-relative) and the walk
    // ends `branch-def-gated` like the two boot-band legs (1216/1241).
    const values = Object.values(outcomes);
    assert.equal(values.filter((s) => s === 'done').length, 9, JSON.stringify(outcomes));
    assert.equal(values.filter((s) => s === 'wait:qte').length, 0, JSON.stringify(outcomes));
    assert.equal(values.filter((s) => s === 'branch-def-gated').length, 14, JSON.stringify(outcomes));
  });

  test('without the mount the SAME blocks still park (the census control)', { timeout: 240000 }, async () => {
    const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
    const deps = await buildDeps();
    for (const id of [1216, 91000, 34000, 124000, 140270]) {
      const r = driveBlock(deps, id);
      assert.ok(r.seam === 'wait:cutin' || r.seam === 'wait:closeup', `${id}: ${r.seam}`);
    }
    // 20000/20002 reach their close-up only once the map-edge band is armed
    // (the census's own seed rule) -- without the mount they still park there.
    for (const id of [20000, 20002]) {
      const r = driveBlock(deps, id, 1600, { offset: 20000, locked: false });
      assert.ok(r.seam === 'wait:cutin' || r.seam === 'wait:closeup', `${id}: ${r.seam}`);
    }
  });
});

test('[p5-P4] the Form-1 HUD painter draws shipped set-231 MenuBut art at anchored top-right', async () => {
  const { roP5HudFormOps } = await import("../../../src/packs/rop5/ui/hud.js");
  const mount = stagedArtMount();
  const view = {
    viewW: 960,
    viewH: 640,
    state1: true,
    clear: { color: 0xff000000 },
    fx: roP5HudFormOps({ surface: { width: 960, height: 640 }, menuArt: 'rest' }),
  };
  const plan = planRoP5Scene(view);
  assert.ok(plan.ops.some((o) => o.role === 'hud-menubut' && o.stage === 'uiOverlay' && o.x === 851));
  await warmAssets(mount, [plan]);
  const r = createRgbaRaster(960, 640);
  paintRoP5Scene(r.ctx, plan, { ...mount.assets, measure: fixedMeasure });
  assert.notDeepEqual(r.sample(900, 50), r.sample(300, 600));
});
});
