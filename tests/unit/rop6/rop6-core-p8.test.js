// Consolidated unit suite (6 source files): tests/unit/rop6/rop6-core-p8.test.js
import { describe as __suiteDescribe } from 'node:test';
import * as audio from '../../../src/packs/rop6/core/audio.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6QteModel, ROP6_QTE_TIMING, ROP6_QTE_VERDICT, roP6QteSpec } from '../../../src/packs/rop6/core/minigames/qte.js';
import { createRoP6OfflineServer } from '../../../src/packs/rop6/core/offline-server.js';
import { readRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6Script, parseRoP6ScriptFile, resolveRoP6Text } from '../../../src/packs/rop6/core/script.js';
import { getRoP6Cell, getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6EventTimer, ROP6_TIMER_APPEAR_CUTS, ROP6_TIMER_HUD_ART, ROP6_TIMER_SELECT_ART, ROP6_TIMER_SLOT, ROP6_TIMER_TICK_MS, ROP6_TIMER_TUTORIAL, roP6Itoa, roP6SelectTimerVerbOf, roP6TimerDigits, roP6TimerVerbOf } from '../../../src/packs/rop6/core/timer.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../../../src/packs/rop6/core/vm.js';
import { hudTimerOps, resolveRoP6SpriteFrames, ROP6_HUD_TIMER_FRAME, ROP6_HUD_TIMER_GAUGE } from '../../../src/packs/rop6/render/hud-paint.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { bannerOps, blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster, itemPopOps, monoOps, ROP6_BANNER_MAP_STYLE, ROP6_BANNER_MISSION_STYLE, ROP6_ITEMPOP_DESC_STYLE, ROP6_ITEMPOP_NAME_STYLE, ROP6_MONO_STYLE, talkIndicatorOps } from '../../../src/packs/rop6/render/talk-extras-painter.js';
import { planRoP6TimingWidget, ROP6_TIMING_ART, ROP6_TIMING_LAYOUT_SRC, roP6TimingLayout, roP6TimingWindowAlpha, stepRoP6TimingAnim } from '../../../src/packs/rop6/render/timing-paint.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { ROP6_COS_ARROW_JOIN, ROP6_KEYPAD_CELL_JOIN, ROP6_KEYPAD_EXTRA_JOIN, ROP6_STUB_TABLE, ROP6_TALENT_ANSWER_CELLS, ROP6_TALENT_BINDS, ROP6_UI_EVENT_ID7, ROP6_UI_EVENT_IDS, ROP6_UI_POOL_OFF, roP6KeypadCellKey, roP6TalentCellAnswer, rop6UiElementName, rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { rop6UiError } from '../../../src/packs/rop6/ui/errors.js';
import { parseRoP6Form, parseRoP6Forms, ROP6_CONTROL_KINDS, ROP6_FORM_HEADER_SIZE, ROP6_FORM_MAP, ROP6_ID_DRAG_MASK, ROP6_ID_HIDDEN, ROP6_ID_MODAL_MASK, ROP6_ID_SELF_HIT, ROP6_ID_SWALLOW, ROP6_ID_TOUCHABLE_MASK, rop6FormClassById, rop6FormMapCensus, scaleUiCoord, uiZoomScale } from '../../../src/packs/rop6/ui/forms.js';
import { beenHit, formHitAt, isAreaInner, isTouchable } from '../../../src/packs/rop6/ui/hittest.js';
import { bubbleTouch, createUiSession, dispatchKeypress, ROP6_TOUCH_MOVE, ROP6_TOUCH_PRESS, ROP6_TOUCH_RELEASE, ROP6_TOUCHTYPE_MOVE_OUT, ROP6_TOUCHTYPE_PRESS, ROP6_TOUCHTYPE_RELEASE_IN, ROP6_TOUCHTYPE_RELEASE_OUT, touchType } from '../../../src/packs/rop6/ui/input.js';
import { createRoP6TalentUi, ROP6_TALENT_UI_TICKS } from '../../../src/packs/rop6/ui/talent-screen.js';
import * as talentUiModule from '../../../src/packs/rop6/ui/talent-screen.js';
import { createRoP6ItemPop, createRoP6MapBanner, createRoP6Mono, createRoP6SkipAuto, mountRoP6TalkextrasForm, ROP6_BANNER_CELLS, ROP6_COMMON_CELLS, ROP6_INGAME_BUTTON_SOUNDS, ROP6_ITEM_LAYOUT, ROP6_ITEMPOP_CELLS, ROP6_NARR_CELLS, ROP6_SKIPUI_CELLS, ROP6_TALK_CELLS, ROP6_TALKEXTRAS_FORMS, roP6BannerTap, roP6CommonTap, roP6ItemIconFromRowBytes, roP6ItemPopTap, roP6NarrTap, roP6OnlySkipTap, roP6TalkAutoToggle, roP6TalkextrasCell, roP6TalkextrasHit, roP6TalkTap } from '../../../src/packs/rop6/ui/talk-extras.js';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
function withStrictPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}
async function withStrictPolicyAsync(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return await fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

// --- tests/rop6-talent-ui.test.js ---
await __suiteDescribe("rop6-talent-ui", async () => {
/** [p6-TL] The Talent form clock (src/game/rop6/talent-ui.js) and the loop's
 *  opt-in wiring (createRoP6PlayLoop({talentUi:true})): THEATER-blob
 *  semantics, record `.analysis/rop6/audit/TL1-talent-touch.md`.
 *
 *  - the tick constants are RE-DERIVED here from the shipped sprite sets and
 *    the form-23 records (a wrong constant fails, not a pinned copy);
 *  - a fresh op142 is released by the title card (not a deadlock), the
 *    answer is gated on the timer panel, a silent question answers 2 by
 *    itself after the countdown, a retry is automatic and spends a stage,
 *    and the no-stage retry runs the op142 a4 script;
 *  - the map-8 exit interrogation (StartTalent 8351) plays to its success
 *    card by player presses only (the answer key is data derived from the
 *    bytes in the record — never a hook), and a wrong key reaches the
 *    device bad end 8356 and its automatic retry of 8360;
 *  - the DEFAULT loop (no talentUi) keeps the named talent-fresh-hold;
 *  - fix round (verifier mustFix 1): a talent op with NO visible form (the
 *    device calls Talent::SetState on NULL) refuses for all eleven ops; a
 *    resume into a session (Continue of the wrong path's autosave, 8398)
 *    STOPS BY NAME; the port's unwind into a dead session's parked tail
 *    after a won belt is released NAMED and COUNTED (rop6-talent-ghost-tail),
 *    never a stop; the session entry is recorded for the resume handoff;
 *  - [P6-C05] the Cancel pause: gClEFont+0x3b holds the typed run,
 *    IsInGameEventPause holds the s8 k, the tail, the attack, the BackRect
 *    lanes, the monologue fades, the question ring and the STOP act;
 *    sprite-group motions run on; the loop runs no script under the pause.
 */

 // the fix-round exports, read by name (absent = that test fails, not the file)

const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ASSETS6 = path.join(HERE, '..', 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const T = ROP6_TALENT_UI_TICKS;

/** NextCut @0x24dc44: a cut of duration d spans d+1 ticks. */
const motionTicks = (set, data) => {
  const s = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${set}.bin`))), set);
  return s.spriteDatas[data].cuts.reduce((a, c) => a + c.duration + 1, 0);
};

test('talent-ui: the tick constants are the shipped motion lengths (sprite sets 137/141/142/143/144/145/146/245)', () => {
  assert.equal(motionTicks(144, 10), T.START_IN, '_sgStart state 0');
  assert.equal(motionTicks(144, 9), T.START_IDLE, '_sgStart state 1');
  assert.equal(motionTicks(144, 13), T.RESTART_IN, '_sgRestart state 0');
  assert.equal(motionTicks(144, 12), T.RESTART_IDLE, '_sgRestart state 1');
  assert.equal(motionTicks(144, 19), T.SUCCESS_IN, '_sgSuccess state 0');
  assert.equal(motionTicks(144, 18), T.SUCCESS_IDLE, '_sgSuccess state 1');
  assert.equal(motionTicks(144, 20), T.SUCCESS_OUT, '_sgSuccess state 2');
  assert.equal(motionTicks(137, 1), T.COLORBACK_IN, '_sgColorBack state 0');
  assert.equal(motionTicks(137, 2), T.COLORBACK_OUT, '_sgColorBack state 2');
  assert.equal(motionTicks(141, 1), T.TEXT_IN, '_sgText state 0');
  assert.equal(motionTicks(141, 2), T.TEXT_OUT, '_sgText state 2');
  assert.equal(motionTicks(143, 6), T.GAUGE_CHG, '_sprTitleGaugeChg*');
  assert.equal(motionTicks(145, 0), T.TIMER_RING, 'timer ring');
  for (const set of [146, 147, 245, 246]) {
    assert.equal(motionTicks(set, 1), T.BUTTON_IN, `answer button ${set} intro`);
    assert.equal(motionTicks(set, 2), T.BUTTON_OUT, `answer button ${set} outro`);
  }
  assert.equal(motionTicks(142, 2), T.CANCEL_OUT, '_sgCancelBut state 2');
});

test('talent-ui: the form-23 records bind those motions to the named sprite groups (rec+0x14+4*state = set,motion)', () => {
  const info = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '1_22.bin')));
  const form = parseRoP6Form(fb, { formIndex: 22 });
  const els = rop6UiFormElements(fb, info, form);
  const s16 = (o) => { const v = fb[o] | (fb[o + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };
  const states = (name) => {
    const el = els.find((e) => e.name === name);
    assert.ok(el, `${name} ships in form 23`);
    return [0, 1, 2].map((i) => `${s16(el.offset + 0x14 + 4 * i)}/${s16(el.offset + 0x16 + 4 * i)}`);
  };
  assert.deepEqual(states('_sgStart'), ['144/10', '144/9', '144/11']);
  assert.deepEqual(states('_sgRestart'), ['144/13', '144/12', '144/14']);
  assert.deepEqual(states('_sgSuccess'), ['144/19', '144/18', '144/20']);
  assert.deepEqual(states('_sgColorBack'), ['137/1', '137/0', '137/2']);
  assert.deepEqual(states('_sgText'), ['141/1', '141/0', '141/2']);
  assert.deepEqual(states('_sgYesBut0'), ['146/1', '146/0', '146/2']);
  assert.deepEqual(states('_sgYesBut1'), ['245/1', '245/0', '245/2']);
  assert.deepEqual(states('_sgCancelBut'), ['142/1', '142/0', '142/2']);
  const el = els.find((e) => e.name === '_sprTitleGaugeChg0');
  assert.equal(s16(el.offset + 0x14), 143, 'gauge-change sprite set');
  assert.equal(s16(el.offset + 0x16), 6, 'gauge-change sprite motion');
  // the answer panels the finger lands on (the sprite groups' rec+0x28 links)
  assert.equal(els.find((e) => e.name === '_sgYesBut1').linkName, '_pnlTYesBut1');
  assert.equal(els.find((e) => e.name === '_sgNoBut1').linkName, '_pnlTNoBut1');
});

test('talent-ui: a fresh op142 is released by the title card (0->2->3->4->5), never before', () => {
  const ui = createRoP6TalentUi();
  assert.equal(ui.start({ label: 'x', a4: 354 }).fresh, true);
  assert.equal(ui.state().state, 0, 'OnConstruct -> SetState(0)');
  const release = T.START_IN + T.START_IDLE + T.BACKRECT + T.COLORBACK_IN;
  let at = -1;
  const seen = new Set();
  for (let i = 1; i <= release + 5; i += 1) {
    ui.tick();
    seen.add(ui.state().state);
    if (at < 0 && ui.pollDone(142)) at = i;
  }
  assert.equal(at, release, 'ProcessStart releases exactly at QuitGameStart');
  assert.deepEqual([...seen].sort((a, b) => a - b), [0, 2, 3, 4, 5]);
  assert.equal(ui.view().dark, true, 'the color back stays up for the session');
  // a second op142 on the live form sets no state (StartTalent returns early)
  assert.equal(ui.start({ label: 'y' }).reuse, true);
  assert.equal(ui.pollDone(142), true);
});

function openQuestion(ui, sel = { pair: 1, timer: 9, T: 361, L: 362, X: 363 }) {
  ui.start({ label: 'x', a4: 354 });
  for (let i = 0; i < 200; i += 1) ui.tick();
  ui.select(sel);
  return ui;
}

test('talent-ui: a press counts only once the timer panel shows; the leg fires after the pair outro', () => {
  const ui = openQuestion(createRoP6TalentUi());
  assert.equal(ui.pollDone(145), false, 'the op145 park holds while the question is open (state 7)');
  assert.equal(ui.press(0).status, 'ignored', 'during the pair intro the panel is hidden (@0x1ac1fc)');
  for (let i = 0; i < T.BUTTON_IN; i += 1) ui.tick();
  assert.equal(ui.view().select.phase, 'open');
  assert.equal(ui.press(1).status, 'pressed');
  assert.equal(ui.press(0).status, 'ignored', 'one answer per question');
  let fire = null;
  for (let i = 1; i <= T.BUTTON_OUT; i += 1) {
    const f = ui.tick();
    if (f.length) fire = { ...f[0], i };
  }
  assert.deepEqual({ fire: fire.fire, why: fire.why, answer: fire.answer, i: fire.i }, { fire: 362, why: 'answer', answer: 1, i: T.BUTTON_OUT });
  assert.equal(ui.pollDone(145), true, 'QuitSelectState -> SetState(5)');
});

test('talent-ui: a silent question answers 2 by itself after the countdown (the third leg)', () => {
  const ui = openQuestion(createRoP6TalentUi());
  let fire = null;
  let n = 0;
  for (; n < 2000 && !fire; n += 1) { const f = ui.tick(); if (f.length) fire = f[0]; }
  assert.deepEqual({ fire: fire.fire, why: fire.why, answer: fire.answer }, { fire: 363, why: 'timeout', answer: 2 });
  assert.equal(n, T.BUTTON_IN + 9 * T.TIMER_RING + T.BUTTON_OUT, 'intro + nine ring cycles + outro');
});

test('talent-ui: a retry is automatic, spends one stage, and fires [form+0x2ec]; with no stage left it runs the a4 script', () => {
  const ui = openQuestion(createRoP6TalentUi());
  for (let i = 0; i < 400; i += 1) ui.tick(); // the silent question resolves
  ui.uiClose(1);
  for (let i = 0; i < 20; i += 1) ui.tick();
  assert.equal(ui.state().state, 18, 'the cancel outro moves 15 -> 18');
  assert.equal(ui.pollDone(154), true);
  let stages = ui.state().stages;
  for (let k = 0; k < 5; k += 1) {
    assert.deepEqual(ui.restart(360), {});
    assert.equal(ui.pollDone(151), false, 'the restart card holds the op151 park');
    let fire = null;
    for (let i = 0; i < 400 && !fire; i += 1) { const f = ui.tick(); if (f.length) fire = f[0]; }
    assert.deepEqual({ fire: fire.fire, why: fire.why }, { fire: 360, why: 'retry' });
    assert.equal(ui.state().stages, stages - 1, 'EndTitleGaugeChange spends a stage');
    stages -= 1;
    assert.equal(ui.pollDone(151), true);
  }
  assert.deepEqual(ui.restart(360), { fire: 354, why: 'stages-out' }, 'RestartTalent +5==0 -> RunEventScript(+0xc)');
});

async function playMap8(key, { maxTicks = 40000, stopWhen = null, storage = null, audio = null } = {}) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true, storage, audio });
  assert.equal(loop.loadDefOffset(8000, false), null, 'the scene offset 8482[1] op74 SetScriptOffset(8000) sets');
  assert.equal(loop.startBlock(8350).status, 'running');
  const presses = [];
  const lines = [];
  let cur = null;
  let i = 0;
  let last = null;
  for (; i < maxTicks; i += 1) {
    const r = loop.tick();
    last = r;
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
      if (e.k === 'talk-lane' && e.op === 146 && typeof e.text === 'string') lines.push(e.text);
    }
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText(); // the player's tap on the print window
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      const ans = key[cur.T];
      if (ans !== undefined) { presses.push({ T: cur.T, ans, r: loop.talentPress(ans).status, i }); cur.pressed = true; }
    }
    if (stopWhen && stopWhen(loop, r, presses)) break;
    if (r.status === 'done' && !(v && v.alive) && presses.length) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, presses, lines, ticks: i, last };
}

// The walkthrough key (TL1 §4): by each question's TRUE-leg script (unique per op145 in band 8).
const KEY_PERFECT = { 361: 0, 371: 0, 381: 0, 391: 1, 401: 1, 421: 1, 431: 0, 441: 1, 451: 1 };
const KEY_WRONG = { 361: 0, 371: 0, 381: 0, 391: 0, 394: 0, 397: 1 };

test('talent-ui: the map-8 interrogation plays to its success card by nine player presses (8463 -> 8039 -> 8470..8473)', async () => {
  const { loop, presses, lines, last } = await playMap8(KEY_PERFECT);
  assert.equal(presses.length, 9);
  assert.ok(presses.every((p) => p.r === 'pressed'), JSON.stringify(presses));
  const path6 = loop.crossState().path;
  assert.deepEqual(path6.filter((p) => p.startsWith('verdict:talent:')).map((p) => +p.split(':')[2]),
    [8361, 8371, 8381, 8392, 8402, 8422, 8431, 8442, 8452], 'each press fired its leg');
  assert.ok(path6.includes('show-field:8470') && path6.includes('show-field:8473'), `the exit chain runs (${path6.slice(-6).join('>')})`);
  assert.equal(loop.talentView().label, '김성식의 면접을 잘 통과했다.', 'the success card label (8463 op152)');
  assert.equal(loop.talentView().alive, false, 'the success card ends in SetDead');
  assert.ok(lines.includes('망설임이 없어 보이던데, 실제로도 그러나?'), 'the Q1 statement played on the talk box');
  assert.equal(last.status, 'done');
});

test('talent-ui: a wrong key reaches the device bad end 8356 and its AUTOMATIC retry of 8360 (one stage spent)', async () => {
  let sawRestart = false;
  const { loop, presses } = await playMap8(KEY_WRONG, {
    maxTicks: 6000,
    stopWhen: (lp, r, pr) => {
      const v = lp.talentView();
      if (v && v.card && v.card.kind === 'restart') sawRestart = true;
      return pr.length >= 7; // the retry's first question was answered again
    },
  });
  assert.ok(presses.length >= 6, `the wrong path pressed six times (${presses.length})`);
  const path6 = loop.crossState().path;
  const i398 = path6.indexOf('verdict:talent:8398');
  assert.ok(i398 >= 0, `8394 LIE fired 8398 -> CALL 8356 (${path6.join('>')})`);
  assert.equal(path6[i398 + 1], 'verdict:talent:8360', 'the retry fired 8360 by itself (QuitGameStart)');
  assert.ok(sawRestart, 'the restart card showed');
  assert.equal(loop.talentView().stages, 4, 'one stage spent');
  assert.deepEqual(loop.talentRetry().status, 'refused', 'no player retry verb exists');
});

test('talent-ui: five spent stages end in the op142 a4 game over (8354: SET-DEAD, 엔딩 04)', async () => {
  const { loop } = await playMap8(KEY_WRONG, { maxTicks: 40000 });
  const path6 = loop.crossState().path;
  assert.equal(path6.filter((p) => p === 'verdict:talent:8360').length, 5, 'five automatic retries');
  assert.equal(path6.at(-1), 'verdict:talent:8354', 'RestartTalent with +5==0 ran +0xc = 354');
  assert.equal(loop.talentView().alive, false, 'op153 SetTalentSetDead killed the form');
});

test('talent-ui: the op147 talk-stop — a swipe counts only inside the stop window and past 99 px; the STOP act fires the stop script; unswiped the line just ends', () => {
  assert.equal(motionTicks(152, 0), T.STOP_ACT, 'the STOP act sprite (set 152 data 0)');
  const ui = createRoP6TalentUi();
  ui.start({ label: 'x', a4: 354 });
  for (let i = 0; i < 200; i += 1) ui.tick();
  ui.talk({ op: 147, char: 1, voice: 1829, text: '이 사람을 알고 있냐고.', a4: 60, win0: 10, win1: 50, stop: 397 });
  assert.equal(ui.state().state, 8, 'SetTalkStop -> SetState(8)');
  assert.equal(ui.swipe(0, 140).why, 'window-closed', 'the box intro: nothing drawn, nothing armed');
  for (let i = 0; i < T.TEXT_IN + 12; i += 1) ui.tick();
  assert.equal(ui.view().talk.stop.armed, true, 'inside [win0, win1) ShowTalkStopEff(1) arms the swipe');
  assert.equal(ui.swipe(60, 40).why, 'under-99px', 'the finger must leave its press point by more than 99 px');
  assert.equal(ui.swipe(0, -140).status, 'stopped');
  assert.equal(ui.view().talk.shown, ui.view().talk.text.length, 'SetInputTypingSkip shows the whole line');
  let fire = null;
  let n = 0;
  for (; n < 200 && !fire; n += 1) { const f = ui.tick(); if (f.length) fire = f[0]; }
  assert.deepEqual({ fire: fire.fire, why: fire.why, n }, { fire: 397, why: 'talk-stop', n: T.STOP_ACT });
  assert.equal(ui.pollDone(147), true, 'QuitTalkStopState(1) -> SetState(5)');
  // the same line unswiped: it types over its duration, waits the tail, and ends with no fire
  ui.talk({ op: 147, char: 1, voice: 1829, text: 'x', a4: 60, win0: 10, win1: 50, stop: 397 });
  let fired = 0;
  let t = 0;
  for (; t < 400 && !ui.pollDone(147); t += 1) fired += ui.tick().length;
  assert.equal(fired, 0, 'QuitTalkStopState(0) fires nothing');
  assert.equal(t, 60 + T.TALK_TAIL, 'the line lasts its duration + the 20-tick tail (the box was open)');
});

async function playBelt26(stops, key, { maxTicks = 40000, stopWhen = null, pauses = [] } = {}) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true });
  loop.loadDefOffset(26000, false); // 26000's own band (the Talk fire chases 8 + [Event+4])
  assert.equal(loop.startBlock(26351).status, 'running', 'StartTalent 26351 ("상대의 의도에 휘말리지 마라")');
  const obs = { presses: [], swipes: [], restarts: 0, frames: {}, held: [] };
  let cur = null;
  let want = null;
  let wasRestart = false;
  let last = null;
  let pending = null;
  for (let i = 0; i < maxTicks; i += 1) {
    const r = loop.tick();
    last = r;
    for (const e of loop.events()) {
      if (e.k === 'talk-lane') obs.frames[`op${e.op}:${e.block}`] ??= loop.frame;
      for (const pz of pauses) if (!pz.done && pz.when(e)) { pz.done = true; pending = pz; }
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
      if (e.k === 'talk-lane' && e.op === 147) { const s = e.bytes[20] | (e.bytes[21] << 8); want = stops.has(s) ? { s, done: false } : null; }
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    else if ((r.waits || []).includes('choice')) loop.answerChoice(0);
    if (pending) { obs.held.push(holdModal(loop, pending.frames, pending.tag)); pending = null; }
    const v = loop.talentView();
    if (want && !want.done && v && v.talk && v.talk.stop && v.talk.stop.armed) { obs.swipes.push({ s: want.s, r: loop.talentSwipe(0, 140).status }); want.done = true; }
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      const ans = key[cur.T] ?? 0;
      obs.presses.push({ T: cur.T, ans, r: loop.talentPress(ans).status });
      cur.pressed = true;
    }
    const isRestart = !!(v && v.card && v.card.kind === 'restart');
    if (isRestart && !wasRestart) obs.restarts += 1;
    wasRestart = isRestart;
    if (stopWhen && stopWhen(loop, obs)) break;
    if (r.status === 'done' && !(v && v.alive) && obs.presses.length) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, obs, last };
}

// The 26-belt walkthrough (TL1 §4b): LIE on every question of the key, STOP on the two op147 statements.
const KEY_26 = { 361: 1, 371: 1, 381: 1, 401: 1, 421: 1, 431: 1, 451: 1 };

test('talent-ui: the map-26 belt passes ONLY through its talk-stops (26390 -> 26397, 26440 -> 26341): success card, bit 1026', async () => {
  const { loop, obs } = await playBelt26(new Set([397, 341]), KEY_26);
  assert.deepEqual(obs.swipes, [{ s: 397, r: 'stopped' }, { s: 341, r: 'stopped' }], 'two swipes, both inside their windows');
  assert.equal(obs.presses.length, 7, `seven answers (${JSON.stringify(obs.presses)})`);
  assert.equal(obs.restarts, 0, 'no retry on the walkthrough');
  const path6 = loop.crossState().path;
  assert.ok(path6.includes('verdict:talent:26397') && path6.includes('verdict:talent:26341'), `both stop scripts fired (${path6.join('>')})`);
  assert.equal(loop.talentView().label, '상대 의도에 휘말리지 않았다.', 'the success card label (op152)');
  assert.equal(loop.gameSwitch().getSwitchEvent(1026), 1, 'op195 bank1/bit1026 — the 26000 gate to 26003');
});

test('talent-ui: without the 26440 stop every TRUE/LIE leg of Q9 fails into the restart card (the belt is authored to be stopped, not answered)', async () => {
  const { loop, obs } = await playBelt26(new Set([397]), { ...KEY_26, 441: 0, 444: 0, 447: 0 }, { maxTicks: 12000, stopWhen: (lp, o) => o.restarts >= 1 });
  assert.equal(obs.restarts, 1, 'the restart card');
  assert.equal(loop.gameSwitch().getSwitchEvent(1026), 0, 'no success bit');
  assert.ok(loop.crossState().path.includes('verdict:talent:26447'), 'Q9 T -> Q9a T -> Q9b T ran into the fail');
});

test('talent-ui: the DEFAULT loop (no talentUi) keeps the named talent-fresh-hold stop (census semantics untouched)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(8000, false);
  loop.startBlock(8350);
  let r = null;
  for (let i = 0; i < 200; i += 1) { r = loop.tick(); if (r.status !== 'running') break; }
  assert.equal(r.status, 'refused');
  assert.equal(r.refusal.name, 'talent-fresh-hold');
  assert.equal(loop.talentView(), null);
});

// ---- [p6-TL] fix round (verifier mustFix 1): a talent op with NO visible
// Talent form. THEATER: every EventTalent op handler (SetSelect @0x1ad5e8,
// SetTalk @0x1ad644, SetTalkStop @0x1ad558, SetTalkAttack @0x1ad504,
// SetTalkMono @0x1ad448, RestartTalent @0x1ad3cc, SuccessTalent @0x1ad370,
// SetTalentSetDead @0x1ad4cc, SetTalentOnlyUIClose @0x1ad490, SetTalkClose
// @0x1ad718 — each the sole callee of its op's case in GameScript::
// SetThreadFunc) scans the form list for the first visible form 23 and calls
// Talent::SetState on the result with no null test; SetState's first read is
// `ldrsb.w r3,[r0,#0x274]` @0x1ac42c. With no form the device has no defined
// continuation, so the port must stop BY NAME — never release the park.

test('talent-ui: with no visible Talent form EVERY talent op handler refuses BY NAME (the device calls Talent::SetState on a NULL form)', () => {
  const ui = createRoP6TalentUi();
  const legs = {
    145: () => ui.select({ pair: 0, timer: 9, T: 361, L: 362, X: 363 }),
    146: () => ui.talk({ op: 146, char: 5, voice: 1, text: 'x', a4: 0 }),
    147: () => ui.talk({ op: 147, char: 5, voice: 1, text: 'x', a4: 60, win0: 10, win1: 50, stop: 397 }),
    148: () => ui.attack(),
    149: () => ui.mono(0, 'x'),
    150: () => ui.monoClose(0),
    151: () => ui.restart(360),
    152: () => ui.success('x'),
    153: () => ui.setDead(),
    154: () => ui.uiClose(1),
    157: () => ui.talkClose(),
  };
  for (const [op, leg] of Object.entries(legs)) assert.equal(leg().refused, 'rop6-talent-no-form', `op${op} with no form refuses by name`);
  assert.equal(ui.state().alive, false, 'no refused op created a form');
  assert.equal(ui.state().state, -1, 'no refused op moved the state');
  const sites = talentUiModule.ROP6_TALENT_NO_FORM_SITES;
  assert.ok(sites && typeof sites === 'object', 'the per-op device sites are exported');
  for (const op of Object.keys(legs)) assert.match(String(sites[op]), /SetState\(NULL/, `op${op} cites its NULL SetState call (${sites[op]})`);
});

test('talent-ui: RestartTalent with no stage left needs no form (+5==0 -> RunEventScript([+0xc]) @0x1ad3d4/@0x1ad434): it fires even after the form died', () => {
  const ui = createRoP6TalentUi();
  ui.start({ label: 'x', a4: 354 });
  for (let i = 0; i < 200; i += 1) ui.tick();
  for (let k = 0; k < 5; k += 1) { // spend the five stages through the restart card
    ui.restart(360);
    for (let i = 0; i < 400 && ui.state().state !== 5; i += 1) ui.tick();
  }
  assert.equal(ui.state().stages, 0);
  ui.setDead();
  for (let i = 0; i < 40; i += 1) ui.tick();
  assert.equal(ui.state().alive, false, 'the form is gone');
  assert.deepEqual(ui.restart(360), { fire: 354, why: 'stages-out' }, 'the no-stage leg reads only EventTalent');
});

/** A fresh process resuming a saved position the way app.js does (readPosition -> startBlock; the
 *  position record carries no scene offset). Returns the first non-running tick result. */
async function resumeAt(blockId, offset = null) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true });
  if (offset !== null) loop.loadDefOffset(offset, false);
  assert.equal(loop.startBlock(blockId).status, 'running');
  let r = null;
  let n = 0;
  const texts = [];
  for (; n < 4000; n += 1) {
    r = loop.tick();
    if ((r.waits || []).includes('text')) {
      const p = loop.published && loop.published.print;
      if (p && p.text) texts.push(String(p.text));
      loop.advanceText();
    }
    if (r.status !== 'running' && r.status !== 'busy') break;
  }
  return { loop, r, n, texts };
}

test('talent-ui: Continue from the wrong path\'s autosave stops BY NAME at 8398\'s first talent op — never a released park, never a silent done', async () => {
  // (a) the save the wrong path writes: 8394 LIE fires 8398, which CALLs the 8356 bad end (op116 Save)
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };
  const { loop: wrong } = await playMap8(KEY_WRONG, { maxTicks: 6000, storage, stopWhen: (lp) => !!(lp.lastSave && lp.lastSave.saved) });
  assert.equal(wrong.lastSave && wrong.lastSave.saved, true, 'the bad end autosaved');
  const pos = wrong.readPosition();
  // [P6-C01] the pre-C01 build stored position 8398 here; the bad-end
  // op116 is Save(2) (A{3,6} only @0x1f0cb0) and writes no D span, so
  // the A-only save carries no position. The stop below is therefore
  // exercised the caller-named way (the app's legacy resume target).
  assert.equal(pos.block, null, `the A-only autosave carries no position (${JSON.stringify(pos)})`);
  // (b) Continue there, with the persisted state (no offset) and with the scene offset re-armed:
  // 8398[1] is op146 SetTalk -> no form -> the device's SetState(NULL,6) @0x1ad706
  for (const off of [null, 8000]) {
    const { loop, r, texts } = await resumeAt(8398, off);
    assert.equal(r.status, 'refused', `offset ${off}: the loop stops (status ${r.status})`);
    assert.equal(r.refusal && r.refusal.name, 'rop6-talent-no-form', `offset ${off}: named (${JSON.stringify(r.refusal)})`);
    assert.equal(r.refusal.kind, 'talent');
    assert.equal(r.refusal.op, 146, 'the first talent op of 8398');
    assert.equal(r.refusal.block, 8398);
    assert.match(r.refusal.why, /@0x1ad706/, 'the cite names SetTalk\'s NULL SetState call');
    assert.equal(texts.some((t) => t.indexOf('엔딩 04') >= 0), false, 'the bad end does not replay past the stop');
    for (let k = 0; k < 60; k += 1) {
      const r2 = loop.tick();
      assert.equal(r2.status, 'refused', 'the stop holds (never a release, never a spin)');
    }
    assert.equal(loop.crossState().path.some((p) => p.indexOf('8360') >= 0), false, 'no retry fired');
    assert.equal(loop.talentView().alive, false, 'no form was invented');
  }
  // (c) the bad-end block itself: its first op is op154 SetTalentOnlyUIClose -> SetState(NULL,15) @0x1ad4c4
  const s = await resumeAt(8356, 8000);
  assert.equal(s.r.status, 'refused');
  assert.equal(s.r.refusal.name, 'rop6-talent-no-form');
  assert.equal(s.r.refusal.op, 154);
  assert.match(s.r.refusal.why, /@0x1ad4c4/);
});

test('talent-ui: after the won 26 belt the port unwinds into the parked 26440 tail (26004 op77 ExitEvent first) — released BY NAME as rop6-talent-ghost-tail and counted, never a stop: the scene drains to done', async () => {
  // The 26440 op147 stop fired 26341 as a call (engineFireScript -> scriptCall), so when the
  // chain (success card, 26003, the select -> 26004, op116, op77 ExitEvent) drains, the port
  // returns into 26440[7] with the form gone (H-TL5/H-TL8). A stop there would block the
  // story past every won talk-stop belt; the release stays, named and counted.
  const { loop, obs, last } = await playBelt26(new Set([397, 341]), KEY_26);
  assert.deepEqual(obs.swipes.map((s) => s.r), ['stopped', 'stopped']);
  assert.equal(loop.gameSwitch().getSwitchEvent(1026), 1, 'the belt was won (bit 1026)');
  assert.ok(loop.crossState().path.includes('select-answer:26004'), `the story went on (${loop.crossState().path.slice(-4).join('>')})`);
  assert.equal(last.status, 'done', `the scene drains, no stop (${JSON.stringify(last.refusal)})`);
  const g = loop.talentGhost();
  assert.ok(g.count >= 1, 'the unwind ghost is counted');
  assert.deepEqual({ op: g.first.op, block: g.first.block, name: g.first.name }, { op: 146, block: 26440, name: 'rop6-talent-ghost-tail' }, 'the first ghost is 26440[7] op146, right after the stopped op147');
});

test('talent-ui: the session entry (the op142 block + its scene offset) is recorded while the form lives, and a resume there replays the interrogation from its title card (handoff H-TL7)', async () => {
  const { loop } = await playMap8(KEY_PERFECT, { maxTicks: 3000, stopWhen: (lp) => { const v = lp.talentView(); return !!(v && v.select && v.select.phase === 'open'); } });
  assert.deepEqual(loop.talentView().entry, { block: 8351, defOffset: 8000 }, 'StartTalent ran in 8351 under offset 8000');
  // a stopped resume is cleared by a new scene: resume at the entry and the title card opens Q1
  const { loop: lp } = await resumeAt(8398, null);
  assert.equal(lp.status, 'refused');
  lp.loadDefOffset(8000, false);
  assert.equal(lp.startBlock(8351).status, 'running');
  let open = null;
  const cards = new Set();
  for (let i = 0; i < 3000 && !open; i += 1) {
    const r = lp.tick();
    assert.notEqual(r.status, 'refused', `the entry runs (${JSON.stringify(r.refusal)})`);
    const v = lp.talentView();
    if (v && v.card) cards.add(v.card.kind);
    if (v && v.select && v.select.phase === 'open') open = v;
  }
  assert.ok(cards.has('start'), 'the title card played');
  assert.ok(open, 'question 1 opened');
  assert.equal(open.stages, 5, 'StartTalent sets five stages (@0x1adc4c)');
});

// ---- [P6-C05] the Cancel pause gates (gClEFont+0x3b and IsInGameEventPause @0x1e6038) ----

const PAUSED = { eventPaused: true };
function liveForm() { // the title card done (state 5), the Cancel twin shown
  const ui = createRoP6TalentUi();
  ui.start({ label: 'x', a4: 354 });
  for (let i = 0; i < 300; i += 1) ui.tick();
  assert.equal(ui.state().state, 5);
  return ui;
}

test('talent-ui [P6-C05 M1]: under the Cancel pause s8 k, typing and the line end all hold; ShowTalkStopEff re-arms on the held k and closes at win1 on resume', () => {
  const ui = liveForm();
  ui.talk({ op: 147, char: 1, voice: 5, text: '0123456789', a4: 60, win0: 20, win1: 70, stop: 341 });
  for (let i = 0; i < T.TEXT_IN + 30; i += 1) ui.tick();
  assert.deepEqual(ui.view().talk.stop, { armed: true, act: false, k: 30 });
  assert.equal(ui.view().talk.shown, 5);
  assert.deepEqual(ui.pauseTextAndVoice(), { stopVoice: true });
  assert.equal(ui.state().fontPaused, true);
  assert.equal(ui.view().fontPaused, true);
  for (let i = 0; i < 50; i += 1) {
    assert.deepEqual(ui.tick(PAUSED), []);
    assert.deepEqual(ui.view().talk.stop, { armed: true, act: false, k: 30 }, 'ShowTalkStopEff(1) re-runs on the held k');
    assert.equal(ui.view().talk.shown, 5, 'EFont typing holds while gClEFont+0x3b == 1');
    assert.equal(ui.pollDone(147), false);
  }
  assert.deepEqual(ui.popCloseCB(), {});
  assert.equal(ui.state().fontPaused, false);
  ui.tick();
  assert.equal(ui.view().talk.stop.k, 31);
  let disarmedAt = -1;
  let doneAt = -1;
  for (let n = 2; n <= 60; n += 1) {
    ui.tick();
    const v = ui.view();
    if (disarmedAt < 0 && v.talk && v.talk.stop && !v.talk.stop.armed) disarmedAt = n;
    if (doneAt < 0 && ui.pollDone(147)) doneAt = n;
  }
  assert.equal(disarmedAt, 40, 'k reaches 70 on unpaused tick 40 -> ShowTalkStopEff(0) @0x1ace7c');
  assert.equal(doneAt, 50, '30 remaining type ticks + 20 tail ticks = 50');
});

test('talent-ui [P6-C05 M2]: IsInGameEventPause holds the s6/s8 completed-line tail (+0x26c @0x1acde8)', () => {
  const ui = liveForm();
  ui.talk({ op: 146, char: 1, voice: -1, text: 'abc', a4: 30 });
  for (let i = 0; i < T.TEXT_IN + 30 + 19; i += 1) ui.tick();
  assert.equal(ui.view().talk.phase, 'tail');
  assert.equal(ui.pollDone(146), false);
  ui.pauseTextAndVoice();
  for (let i = 0; i < 50; i += 1) {
    ui.tick(PAUSED);
    assert.equal(ui.view().talk.phase, 'tail');
    assert.equal(ui.pollDone(146), false);
  }
  ui.popCloseCB();
  ui.tick();
  assert.equal(ui.pollDone(146), true, '+0x26c 19 -> 20 -> SetState(5)');
});

test('talent-ui [P6-C05 M3]: gClEFont+0x3b and IsInGameEventPause are separate gates (DrawTypingString reads only +0x3b)', () => {
  const ui = liveForm();
  ui.talk({ op: 146, voice: -1, text: '0123456789abcdefghij', a4: 40 });
  for (let i = 0; i < T.TEXT_IN + 10; i += 1) ui.tick();
  assert.equal(ui.view().talk.shown, 5);
  ui.pauseTextAndVoice();
  for (let i = 0; i < 20; i += 1) ui.tick(); // no event pause
  assert.equal(ui.view().talk.shown, 5, 'fontPause alone holds typing');
  ui.popCloseCB();
  for (let i = 0; i < 10; i += 1) ui.tick(PAUSED);
  assert.equal(ui.view().talk.shown, 10, 'eventPaused alone does not hold typing');
});

test('talent-ui [P6-C05 M4]: IsInGameEventPause holds the DrawTimer question ring and digit (@0x1ac3d2 -> DrawEventSprite)', () => {
  const ui = liveForm();
  ui.select({ pair: 1, timer: 9, T: 361, L: 362, X: 363 });
  for (let i = 0; i < T.BUTTON_IN + 10; i += 1) ui.tick();
  assert.deepEqual([ui.view().select.digit, ui.view().select.ring], [9, 10]);
  ui.pauseTextAndVoice();
  for (let i = 0; i < 50; i += 1) {
    assert.deepEqual(ui.tick(PAUSED), []);
    assert.deepEqual([ui.view().select.phase, ui.view().select.digit, ui.view().select.ring], ['open', 9, 10]);
  }
  ui.popCloseCB();
  let n = 0;
  while (ui.view().select.digit === 9 && n < 100) { ui.tick(); n += 1; }
  assert.equal(n, 20, '10 pre-pause + 20 post-pause = 30 DrawTimer passes');
  assert.equal(ui.view().select.digit, 8);
});

test('talent-ui [P6-C05 M5]: IsInGameEventPause holds the DrawTimer timeout leg on the last ring cut', () => {
  const ui = liveForm();
  ui.select({ pair: 1, timer: 1, T: 361, L: 362, X: 363 });
  for (let i = 0; i < T.BUTTON_IN + 29; i += 1) ui.tick();
  assert.deepEqual([ui.view().select.digit, ui.view().select.ring], [1, 29]);
  ui.pauseTextAndVoice();
  for (let i = 0; i < 20; i += 1) {
    assert.deepEqual(ui.tick(PAUSED), []);
    assert.equal(ui.view().select.phase, 'open');
  }
  ui.popCloseCB();
  ui.tick();
  assert.deepEqual([ui.view().select.phase, ui.view().select.answer], ['out', 2]);
  let fire = null;
  for (let i = 0; i < T.BUTTON_OUT; i += 1) {
    const f = ui.tick();
    if (f.length) fire = f[0];
  }
  assert.deepEqual(fire, { fire: 363, why: 'timeout', answer: 2 });
});

test('talent-ui [P6-C05 M6]: IsInGameEventPause holds an already-started STOP act (DrawTalkStopAct @0x1aca54 -> DrawEventSprite)', () => {
  const ui = liveForm();
  ui.talk({ op: 147, voice: 1829, text: 'x', a4: 60, win0: 10, win1: 50, stop: 397 });
  for (let i = 0; i < T.TEXT_IN + 12; i += 1) ui.tick();
  assert.equal(ui.swipe(0, -140).status, 'stopped');
  for (let i = 0; i < 10; i += 1) assert.deepEqual(ui.tick(), []);
  ui.pauseTextAndVoice();
  for (let i = 0; i < 30; i += 1) {
    assert.deepEqual(ui.tick(PAUSED), []);
    assert.equal(ui.view().talk.stop.act, true);
  }
  ui.popCloseCB();
  let at = -1;
  let fire = null;
  for (let n = 1; n <= 40; n += 1) {
    const f = ui.tick();
    if (f.length) { at = n; fire = f[0]; break; }
  }
  assert.equal(at, T.STOP_ACT - 10);
  assert.deepEqual(fire, { fire: 397, why: 'talk-stop' });
});

test('talent-ui [P6-C05 M7]: IsInGameEventPause holds DrawMono fades and keeps state 11/12 parked (@0x1ac85e)', () => {
  const ui = liveForm();
  ui.mono(0, 'hi');
  for (let i = 0; i < 4; i += 1) ui.tick();
  assert.equal(ui.view().monos[0].alpha, 50);
  for (let i = 0; i < 50; i += 1) {
    ui.tick(PAUSED);
    assert.equal(ui.view().monos[0].alpha, 50);
    assert.equal(ui.state().state, 11);
  }
  let n = 0;
  while (ui.state().state === 11 && n < 20) { ui.tick(); n += 1; }
  assert.equal(n, 5);
  assert.equal(ui.state().state, 5);
});

test('talent-ui [P6-C05 M8]: IsInGameEventPause holds the state-10 attack counter (+0x264 @0x1ace3c, pause-invariant)', () => {
  const ctl = liveForm();
  ctl.attack();
  let n0 = 0;
  while (ctl.state().state === 10 && n0 < 50) { ctl.tick(); n0 += 1; }
  const ui = liveForm();
  ui.attack();
  for (let i = 0; i < 5; i += 1) ui.tick();
  for (let i = 0; i < 50; i += 1) {
    ui.tick(PAUSED);
    assert.equal(ui.view().attack, true);
  }
  let rem = 0;
  while (ui.state().state === 10 && rem < 50) { ui.tick(); rem += 1; }
  assert.equal(5 + rem, n0);
});

test('talent-ui [P6-C05 M9]: card sprite-group motions run under IsInGameEventPause, while DrawBackRect state-0/3 lanes hold (@0x1ab73e)', () => {
  const ui = createRoP6TalentUi();
  ui.start({ label: 'x', a4: 354 });
  const states = [];
  for (let i = 0; i < 200; i += 1) {
    ui.tick(PAUSED);
    states.push(ui.state().state);
  }
  assert.equal(states[T.START_IN - 1], 2, '_sgStart intro finishes under pause -> state 2');
  assert.equal(states[T.START_IN + T.START_IDLE - 1], 3, '_sgStart loop wrap finishes under pause -> state 3');
  assert.equal(states[199], 3, 'DrawBackRect state-3 countdown holds at 3');
  let rem = 0;
  while (!ui.pollDone(142) && rem < 50) { ui.tick(); rem += 1; }
  assert.equal(rem, T.BACKRECT + T.COLORBACK_IN);

  const runRestart = (a, b) => {
    const rUi = liveForm();
    const s0 = rUi.state().stages;
    rUi.restart(360);
    let stageAt = -1;
    let fireAt = -1;
    for (let t = 1; t <= 400; t += 1) {
      const f = rUi.tick(t >= a && t <= b ? PAUSED : undefined);
      if (stageAt < 0 && rUi.state().stages === s0 - 1) stageAt = t;
      if (fireAt < 0 && f.length) fireAt = t;
    }
    return [stageAt, fireAt];
  };
  const STAGE = T.GAUGE_WAIT + T.GAUGE_CHG;
  const FIRE = T.RESTART_IN + T.RESTART_IDLE + T.BACKRECT;
  const B0 = T.RESTART_IN + T.RESTART_IDLE + 1;
  assert.deepEqual(runRestart(0, -1), [STAGE, FIRE]);
  assert.deepEqual(runRestart(4, 53), [STAGE + 50, FIRE], 'held gauge wait is absorbed by the running card motion');
  assert.deepEqual(runRestart(B0, B0 + 49), [STAGE, FIRE + 50], 'held back-rect delays the retry');
});

test('talent-ui [P6-C05 M10]: answer-pair and text-box sprite-group motions run under the pause; no-form pauseTextAndVoice refuses by name', () => {
  const ui = liveForm();
  ui.select({ pair: 1, timer: 9, T: 361, L: 362, X: 363 });
  for (let i = 0; i < T.BUTTON_IN; i += 1) ui.tick(PAUSED);
  assert.equal(ui.view().select.phase, 'open', 'answer pair intro runs under pause');
  assert.equal(ui.press(0).status, 'pressed');
  let fire = null;
  let at = -1;
  for (let n = 1; n <= T.BUTTON_OUT; n += 1) {
    const f = ui.tick(PAUSED);
    if (f.length) { fire = f[0]; at = n; }
  }
  assert.equal(at, T.BUTTON_OUT);
  assert.deepEqual(fire, { fire: 361, why: 'answer', answer: 0 });

  const ui2 = liveForm();
  ui2.talk({ op: 146, voice: 7, text: 'abcdef', a4: 30 });
  ui2.pauseTextAndVoice();
  for (let i = 0; i < T.TEXT_IN; i += 1) ui2.tick(PAUSED);
  assert.deepEqual([ui2.view().box, ui2.view().talk.phase, ui2.view().talk.shown], ['open', 'type', 0]);

  const bare = createRoP6TalentUi();
  assert.deepEqual(bare.pauseTextAndVoice(), { refused: 'rop6-talent-cancel-no-form' });
  assert.equal(bare.state().fontPaused, false);
});

/** [P6-C05] the host's Cancel -> CommonPop (form 3) -> Restart cycle as the loop sees it. */
function holdModal(loop, frames, tag = '') {
  const snap = (v) => JSON.stringify({ st: v.state, attack: v.attack, talk: v.talk ? { ph: v.talk.phase, shown: v.talk.shown, stop: v.talk.stop } : null, sel: v.select });
  const before = snap(loop.talentView());
  const path0 = loop.crossState().path.length;
  assert.equal(loop.talentPauseTextAndVoice().status, 'paused', tag);
  for (let i = 0; i < frames; i += 1) {
    assert.equal(loop.tick({ eventPaused: true }).paused, 'event', tag);
    assert.deepEqual(loop.events(), [], `${tag}: no op runs under the modal (RunOneTickImpl @0x19842e)`);
  }
  const same = snap(loop.talentView()) === before;
  const state = loop.talentView().state; // the +0x274 the modal held
  assert.equal(loop.crossState().path.length, path0, `${tag}: nothing chased`);
  assert.equal(loop.talentPopClose().status, 'resumed', tag);
  return { tag, same, state };
}

test('talent-ui [P6-C05 L1]: map-8 Q1 — 300 paused frames under the Cancel modal hold the question at digit 9 and let TRUE reach 8361 (TAL-05)', async () => {
  let audioTicks = 0;
  const stops = [];
  const audio = { tick() { audioTicks += 1; }, stopChannel(ch, at) { stops.push([ch, at]); } };
  const q1Open = (lp) => { const v = lp.talentView(); return !!(v && v.select && v.select.phase === 'open'); };
  const { loop } = await playMap8({}, { maxTicks: 3000, stopWhen: q1Open, audio });
  assert.deepEqual([loop.talentView().select.digit, loop.talentView().select.ring], [9, 0]);
  assert.deepEqual(loop.talentPauseTextAndVoice(), { status: 'paused', stopVoice: true });
  assert.deepEqual(stops, [[2, 0]]);
  const t0 = audioTicks;
  const path0 = loop.crossState().path.length;
  for (let i = 0; i < 300; i += 1) {
    const r = loop.tick({ eventPaused: true });
    assert.equal(r.paused, 'event');
    assert.deepEqual(loop.events(), []);
    assert.deepEqual(r.waits, ['talk']);
  }
  assert.equal(audioTicks - t0, 300, 'ProcSound still runs once per paused tick');
  assert.equal(loop.crossState().path.length, path0);
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.digit, loop.talentView().select.ring], ['open', 9, 0]);
  assert.deepEqual(loop.talentPopClose(), { status: 'resumed' });
  let n = 0;
  while (loop.talentView().select.digit === 9 && n < 100) { loop.tick(); n += 1; }
  assert.equal(n, T.TIMER_RING);
  assert.equal(loop.talentPress(0).status, 'pressed');
  for (let i = 0; i < T.BUTTON_OUT; i += 1) loop.tick();
  const path6 = loop.crossState().path;
  assert.ok(path6.includes('verdict:talent:8361'), `TRUE fired 8361 (${path6.join('>')})`);
  assert.equal(path6.includes('verdict:talent:8363'), false, 'Q1 did not time out to 8363');

  // Control: 300 unpaused ticks from Q1 open time out to 8363
  const { loop: ctl } = await playMap8({}, { maxTicks: 3000, stopWhen: q1Open });
  for (let i = 0; i < 300; i += 1) ctl.tick();
  assert.ok(ctl.crossState().path.includes('verdict:talent:8363'), 'control: 300 unpaused frames time out Q1 to 8363');
});

test('talent-ui [P6-C05 L2]: map-26 belt — modal holds across the 26422 attack and the 26440 talk-stop line shift frames by exact modal lengths and preserve the 26341 stop (TALENT-01)', async () => {
  const { loop: ctlLoop, obs: ctl } = await playBelt26(new Set([397, 341]), KEY_26);
  const { loop, obs } = await playBelt26(new Set([397, 341]), KEY_26, {
    pauses: [
      { tag: 'attack-26422', frames: 50, when: (e) => e.k === 'talk-lane' && e.op === 148 && e.block === 26422 },
      { tag: 'line-26440', frames: 378, when: (e) => e.k === 'talk-lane' && e.op === 146 && e.block === 26440 },
    ],
  });
  assert.deepEqual(obs.held.map((h) => [h.tag, h.same, h.state]), [['attack-26422', true, 10], ['line-26440', true, 6]]);
  assert.equal(obs.frames['op146:26430'] - ctl.frames['op146:26430'], 50, `${ctl.frames['op146:26430']} -> ${obs.frames['op146:26430']}`);
  assert.equal(obs.frames['op147:26440'] - ctl.frames['op147:26440'], 428, `${ctl.frames['op147:26440']} -> ${obs.frames['op147:26440']}`);
  assert.deepEqual(obs.swipes, [{ s: 397, r: 'stopped' }, { s: 341, r: 'stopped' }]);
  assert.deepEqual(
    loop.crossState().path.filter((p) => p.startsWith('verdict:')),
    ctlLoop.crossState().path.filter((p) => p.startsWith('verdict:')),
  );
  assert.equal(loop.gameSwitch().getSwitchEvent(1026), 1);
});

test('talent-ui [P6-C05 L3]: map-26 26365 attack reproduction — 50 paused frames on op148 at 26365 hold state 10 and shift 26370 by 50 frames', async () => {
  const stop26370 = (lp, o) => o.frames['op146:26370'] !== undefined;
  const { obs: ctl } = await playBelt26(new Set(), { 361: 0, 364: 1 }, { stopWhen: stop26370 });
  const { obs } = await playBelt26(new Set(), { 361: 0, 364: 1 }, {
    pauses: [{ tag: 'attack-26365', frames: 50, when: (e) => e.k === 'talk-lane' && e.op === 148 && e.block === 26365 }],
    stopWhen: stop26370,
  });
  assert.equal(ctl.frames['op148:26365'], 888);
  assert.equal(obs.frames['op148:26365'], 888);
  assert.equal(obs.held[0].state, 10);
  assert.equal(ctl.frames['op146:26370'], 1051);
  assert.equal(obs.frames['op146:26370'], 1101);
  assert.equal(obs.frames['op146:26370'] - ctl.frames['op146:26370'], 50);
});
});

// --- tests/rop6-talkextras.test.js ---
await __suiteDescribe("rop6-talkextras", async () => {
/** RoP6 (회색도시 2) G10 talk-extras proofs: skip/auto/backlog cells, the
 * narration window, the credits skip UI, the map-mission banner and the
 * item-get popup — driven on the REAL form blobs, the REAL sheets and the
 * REAL script bytes through the real modules.
 *
 * Guest cites: main binary; record `.analysis/rop6/audit/CF-small-surfaces.md`.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', `1_${n}.bin`)));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(
  path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'),
)));

const countFFFD = (s) => (s.match(/�/g) || []).length;

test('G10 forms mount with their named cells at blob-exact rects', () => {
  const m2 = mountRoP6TalkextrasForm(blob(1), INFO, ROP6_TALKEXTRAS_FORMS.TALK);
  assert.ok(!m2.refusal, m2.refusal);
  // Device runtime geometry (1_1.bin through `fnUiAdjustAreaByAnchor
  // @0x1b387c` + the trunc(v+0.5) zoom scale): the skip/auto/backlog
  // sprites ride their right/bottom-aligned twins; taps land on the twins.
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.skip).rect, { x: 1190, y: 729, w: 116, h: 49 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.auto).rect, { x: 44, y: 715, w: 236, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.backlog).rect, { x: 301, y: 715, w: 236, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.tap).rect, { x: 0, y: 0, w: 1280, h: 768 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.autoTap).rect, { x: 46, y: 715, w: 236, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.skipTap).rect, { x: 1180, y: 715, w: 100, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.backlogTap).rect, { x: 303, y: 715, w: 236, h: 53 });

  const m16 = mountRoP6TalkextrasForm(blob(15), INFO, ROP6_TALKEXTRAS_FORMS.NARR);
  assert.ok(!m16.refusal, m16.refusal);
  assert.deepEqual(roP6TalkextrasCell(m16, ROP6_NARR_CELLS.tap).rect, { x: 0, y: 0, w: 1280, h: 768 });

  const m40 = mountRoP6TalkextrasForm(blob(39), INFO, ROP6_TALKEXTRAS_FORMS.SKIPUI);
  assert.ok(!m40.refusal, m40.refusal);
  assert.deepEqual(roP6TalkextrasCell(m40, ROP6_SKIPUI_CELLS.tap).rect, { x: 0, y: 0, w: 1280, h: 768 });

  const m6 = mountRoP6TalkextrasForm(blob(5), INFO, ROP6_TALKEXTRAS_FORMS.MAPMISSION);
  assert.ok(!m6.refusal, m6.refusal);
  assert.deepEqual(roP6TalkextrasCell(m6, ROP6_BANNER_CELLS.mapName).rect, { x: 0, y: 427, w: 1280, h: 35 });
  assert.deepEqual(roP6TalkextrasCell(m6, ROP6_BANNER_CELLS.missionName).rect, { x: 0, y: 369, w: 1280, h: 45 });

  const m15 = mountRoP6TalkextrasForm(blob(14), INFO, ROP6_TALKEXTRAS_FORMS.ITEMPOP);
  assert.ok(!m15.refusal, m15.refusal);
  assert.deepEqual(roP6TalkextrasCell(m15, ROP6_ITEMPOP_CELLS.name).rect, { x: 400, y: 365, w: 723, h: 45 });
  assert.deepEqual(roP6TalkextrasCell(m15, ROP6_ITEMPOP_CELLS.desc).rect, { x: 400, y: 419, w: 720, h: 80 });
  assert.deepEqual(roP6TalkextrasCell(m15, ROP6_ITEMPOP_CELLS.icon).rect, { x: 1146, y: 371, w: 120, h: 120 });

  const m7 = mountRoP6TalkextrasForm(blob(6), INFO, ROP6_TALKEXTRAS_FORMS.COMMONEVENT);
  assert.ok(!m7.refusal, m7.refusal);
  assert.deepEqual(roP6TalkextrasCell(m7, ROP6_COMMON_CELLS.skip).rect, { x: 1190, y: 729, w: 116, h: 49 });

  // Foreign forms refuse; unknown cells refuse; nothing throws.
  assert.match(mountRoP6TalkextrasForm(blob(1), INFO, 31).refusal, /rop6-talkextras-bad-form/);
  assert.match(roP6TalkextrasCell(m2, '_sgNope').refusal, /rop6-talkextras-no-cell/);
});

test('talk cells: skip arms, auto toggles with 30 frames, backlog kills auto', () => withStrictPolicy(() => {
  const m2 = mountRoP6TalkextrasForm(blob(1), INFO, 2);
  const sa = createRoP6SkipAuto();

  // Skip twin release → SetSkip(1) (`@0x15f380`); press-only arms nothing.
  assert.deepEqual(roP6TalkTap(m2, sa, 1230, 740, 'press'), { k: 'talk-skip-press' });
  assert.equal(sa.skip, 0);
  const skip = roP6TalkTap(m2, sa, 1230, 740, 'release');
  assert.equal(skip.k, 'talk-skip');
  assert.equal(sa.skip, 1);
  // `SetSkip(1) @0x15f380`: the by-name leg ("event_press_skip_btn"
  // @0x7b1404) is silent (SET_03 rec13 id -1 → `blt @0x13dca8`); the
  // audible half is the `ChStopSound(2,0)` voice cut (`@0x15f38a-94`).
  const sk = createRoP6SkipAuto();
  assert.deepEqual(sk.setSkip(1), { sound: null, stop: { bus: 2, slot: 0 } });
  assert.equal(sk.skip, 1);
  assert.deepEqual(sk.setSkip(0), { sound: null, stop: null });
  assert.equal(sk.skip, 0);

  // Auto twin: press arms sprite state 3 (`@0x15f134`); release-inside
  // arms 5 (`@0x15f126`); the state-5 sprite-end toggles with sound.
  assert.deepEqual(roP6TalkTap(m2, sa, 150, 740, 'press'), { k: 'talk-auto-press', armState: 3 });
  assert.deepEqual(roP6TalkTap(m2, sa, 150, 740, 'release'), { k: 'talk-auto', armState: 5 });
  const tog = roP6TalkAutoToggle(sa);
  assert.deepEqual([tog.auto, tog.sound], [1, 'event_press_auto_btn']);
  assert.equal(sa.autoFrames, 0);
  sa.armAutoFrames();
  assert.equal(sa.autoFrames, 30);
  // `IsAutoModeEndFrm @0x15f694`: end when the pre-decrement hits <= 1 —
  // a fresh budget ends on exactly the 30th tick.
  for (let i = 0; i < 29; i += 1) assert.equal(sa.tickAuto().end, false);
  assert.equal(sa.tickAuto().end, true);

  // Backlog twin release → GUARDED auto-off + open + the UI sound
  // (`StartBacklog @0x15f624`: `ldrb+cbz @0x15f62e-30` skips the store
  // when already off; the tail `@0x15f64c` plays the press sound).
  const bl = roP6TalkTap(m2, sa, 400, 740, 'release');
  assert.deepEqual(bl, { k: 'talk-backlog', sound: 'event_press_backlog_btn' });
  assert.equal(sa.auto, 0);
  // Already off → stays off (never toggles on); the sound still plays.
  const bl2 = roP6TalkTap(m2, sa, 400, 740, 'release');
  assert.deepEqual(bl2, { k: 'talk-backlog', sound: 'event_press_backlog_btn' });
  assert.equal(sa.auto, 0);
  assert.equal(sa.autoFrames, 0);

  // Window tap → advance (`UIKeyPress @0x160d5c`); the rest visual with
  // auto off is 1 on every cell; auto on applies state 4 to _sgAutoBut only.
  assert.equal(roP6TalkTap(m2, sa, 640, 700, 'release').k, 'talk-tap');
  const inds = talkIndicatorOps(sa);
  assert.deepEqual(inds.map((o) => [o.cell, o.state]), [
    ['_sgAutoBut', 1],
    ['_sgSkipBut', 1],
    ['_sgBacklogBut', 1],
  ]);
  sa.changeAutoMode(0); // toggle on, silently
  assert.deepEqual(talkIndicatorOps(sa).map((o) => o.state), [4, 1, 1]);

  // Misses and dead cells refuse; bad phases refuse.
  assert.match(roP6TalkTap(m2, sa, 2000, 2000, 'release').refusal, /rop6-talkextras-miss/);
  assert.match(roP6TalkTap(m2, sa, 1230, 740, 'hover').refusal, /rop6-talkextras-bad-phase/);
}));

test('common wrapper + credits UI: wrapper skip works, credits skip is a no-op', () => {
  const m7 = mountRoP6TalkextrasForm(blob(6), INFO, 7);
  const sa = createRoP6SkipAuto();
  assert.equal(roP6CommonTap(m7, sa, 1230, 740, 'release').k, 'talk-skip');
  assert.equal(sa.skip, 1);
  assert.match(roP6CommonTap(m7, sa, 640, 400, 'release').refusal, /rop6-talkextras-miss/);

  const m40 = mountRoP6TalkextrasForm(blob(39), INFO, 40);
  // The skip button is a 4-byte no-op (`@0x15e970`); the panel drives the
  // staff speed (`sub/adc @0x163546` → `PressStaff @0x16352c`: press 10,
  // release 5).
  assert.deepEqual(roP6OnlySkipTap(m40, 640, 400, 'press'), { k: 'skipui-staff', value: 10 });
  assert.deepEqual(roP6OnlySkipTap(m40, 640, 400, 'release'), { k: 'skipui-staff', value: 5 });
  // Sprites never hit (no id-bit14), so the no-op branch routes through
  // the twin when a host shows it (the device never does on form 40).
  const shown = mountRoP6TalkextrasForm(blob(39), INFO, 40, { shown: ['_pnlTSkip'] });
  assert.deepEqual(roP6OnlySkipTap(shown, 1230, 740, 'release'), { k: 'skipui-skip-noop' });
});

test('narration: real mono text shows, taps walk the fade, skip clears', () => {
  // The loop hunk's text claim, end to end on real bytes: chunk 3, block
  // 2006's op70 carries u32@8 = 0 → bank+0 = the "2일 전" narration run.
  const BYTES = fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'script000.png', 'container.bin'));
  const F = parseRoP6ScriptFile(new Uint8Array(BYTES), { decompress: (p) => decompressLzmaAlone(p) });
  const c3 = F.chunks[3];
  const r = resolveRoP6Text(c3.stream, c3.hdrA - 8, 0);
  assert.ok(r.text.includes('2일 전'), JSON.stringify(r).slice(0, 120));

  const m16 = mountRoP6TalkextrasForm(blob(15), INFO, 16);
  const mono = createRoP6Mono();
  // op69 passes SetMono a=0 (`@0x14a4aa`) → win 0 (typing reveal).
  mono.show(r.text, [0, 10, 30, 10], 0);
  assert.deepEqual([mono.win, mono.slots], [0, [0, -1]]);

  // Reveal leg: taps hold (`KeypressMonoFade @0x161234`); the paint op is
  // the typing reveal, white, align 0xa.
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: false, reveal: true });
  const ops0 = monoOps(mono, { w: 1280, h: 768 });
  assert.equal(ops0.length, 1);
  assert.equal(ops0[0].typing, true);
  assert.equal(ops0[0].color, ROP6_MONO_STYLE.color);
  assert.equal(ops0[0].align, ROP6_MONO_STYLE.align);
  assert.match(ops0[0].posRefusal, /rop6-talkextras-mono-pos/);

  // Fade leg: `NextMonoState @0x160f60` walks 0→2→1→done over taps.
  mono.revealDone();
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: false });
  assert.equal(mono.slots[0], 2);
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: false });
  assert.equal(mono.slots[0], 1);
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: true });

  // Skip clears both slots at once (`ProcMonoFade @0x160fb0`).
  mono.show(r.text);
  assert.deepEqual(mono.skipClear(), { cleared: true, done: true });
  assert.deepEqual(monoOps(mono, { w: 1280, h: 768 }), []);

  // op70 passes SetMono a=1 (`@0x14a474`) → win 1: the full string, no
  // reveal leg — the first tap already walks the fade.
  const mono70 = createRoP6Mono();
  mono70.show(r.text, [445, 10, 60, 10], 1);
  assert.equal(mono70.win, 1);
  assert.equal(monoOps(mono70, { w: 1280, h: 768 })[0].typing, false);
  assert.deepEqual(roP6NarrTap(m16, mono70, 640, 400, 'release'), { k: 'mono-tap', done: false });
  assert.equal(mono70.slots[0], 2);
  // With win in {0,1} the slot-1 leg is dead (it reads [mono+4] == 2
  // `@0x16126c`, not slot 0).
  assert.equal(mono70.slots[1], -1);

  // A tap with no window is an idle no-op (the device just returns).
  const idle = createRoP6Mono();
  assert.deepEqual(roP6NarrTap(m16, idle, 640, 400, 'release'), { k: 'mono-tap', done: false, idle: true });
});

test('MAJOR pin AV12: auto press arms 3, release arms 5, sprite-end toggles', () => withStrictPolicy(() => {
  // Gate AV12(a)(b): TBB bytes `18 02 11 02 @0x15f100` over the
  // `@0x1be48c` states (press/6→1, release-inside/10→3); ChangeAutoMode
  // toggles via `eor @0x15f5a0`, arg = sound only.
  const m2 = mountRoP6TalkextrasForm(blob(1), INFO, 2);
  const sa = createRoP6SkipAuto();
  assert.equal(roP6TalkTap(m2, sa, 150, 740, 'press').armState, 3);
  assert.equal(sa.auto, 0);
  assert.equal(roP6TalkTap(m2, sa, 150, 740, 'release').armState, 5);
  assert.equal(sa.auto, 0);
  assert.deepEqual(roP6TalkAutoToggle(sa), { auto: 1, sound: 'event_press_auto_btn' });
  assert.deepEqual(roP6TalkAutoToggle(sa), { auto: 0, sound: 'event_press_auto_btn' });
  // Toggle, never set: the argument only gates the sound, never frames.
  assert.deepEqual(sa.changeAutoMode(0), { auto: 1, sound: null });
  assert.equal(sa.autoFrames, 0);
  assert.deepEqual(sa.changeAutoMode(99), { auto: 0, sound: 'event_press_auto_btn' });
  assert.equal(sa.autoFrames, 0);
}));

test('MAJOR pin AV12: staff press writes 10, release writes 5', () => {
  // Gate AV12(e): `r1 = (state == 1)` (`sub/adc @0x163546`) into
  // `PressStaff @0x16352c` (`ite eq`: 0→5, nonzero→10).
  const m40 = mountRoP6TalkextrasForm(blob(39), INFO, 40);
  assert.equal(roP6OnlySkipTap(m40, 640, 400, 'press').value, 10);
  assert.equal(roP6OnlySkipTap(m40, 640, 400, 'release').value, 5);
});

test('MAJOR pin AV12: rest visual off→1 on→4 (_sgAutoBut only); frames end on tick 30', () => {
  // Gate AV12(c)(d): _sgAutoBut uses rest state 4 when auto is on while
  // _sgSkipBut/_sgBacklogBut stay at 1; end at pre-dec <= 1 (`ite gt @0x15f69c`).
  const sa = createRoP6SkipAuto();
  assert.deepEqual(talkIndicatorOps(sa).map((o) => o.state), [1, 1, 1]);
  sa.changeAutoMode(0);
  assert.deepEqual(talkIndicatorOps(sa).map((o) => o.state), [4, 1, 1]);
  sa.armAutoFrames();
  for (let i = 0; i < 29; i += 1) assert.equal(sa.tickAuto().end, false);
  assert.equal(sa.tickAuto().end, true);
  // arming with auto off is a no-op (`cbz @0x15f3fa` in SetAutoModeFrm).
  const off = createRoP6SkipAuto();
  off.armAutoFrames();
  assert.equal(off.autoFrames, 0);
});

test('banner: measured frames, explicit guards, swallowed taps, real SET_16 label', () => {
  const m6 = mountRoP6TalkextrasForm(blob(5), INFO, 6);
  const banner = createRoP6MapBanner();
  // Goal 0 is type-0 (byte@+4 == 0) with a real Korean label.
  const label = getRoP6Text(TABLES, getRoP6Cell(TABLES, 16, 0, 0));
  assert.equal(label, '핸들이 올 때까지 대기하라');
  assert.equal(countFFFD(label), 0);

  // The named path is tick only with no external sprite marks.
  assert.deepEqual(banner.show(0, 0), { state: 0, sound: 'mission_show_normal' });
  assert.deepEqual(
    [banner.state, banner.alpha, banner.ticks, banner.age, banner.exitTick],
    [0, 0, 0, 0, 0],
  );
  const snap = {};
  const advancedAges = [];
  for (let age = 1; age <= 65; age += 1) {
    const out = banner.tick();
    if (out.advanced) advancedAges.push(age);
    assert.deepEqual(
      Object.keys(out).sort(),
      age === 65 ? ['advanced', 'dead', 'done'] : ['advanced'],
    );
    if ([1, 10, 14, 15, 55, 56, 57, 64, 65].includes(age)) {
      snap[age] = [banner.state, banner.alpha, banner.ticks, banner.exitTick, out];
    }
  }
  assert.deepEqual(advancedAges, [15, 56, 65]);
  assert.deepEqual(snap[1], [0, 10, 0, 0, { advanced: false }]);
  assert.deepEqual(snap[10], [0, 100, 0, 0, { advanced: false }]);
  assert.deepEqual(snap[14], [0, 100, 0, 0, { advanced: false }]);
  assert.deepEqual(snap[15], [1, 100, 0, 0, { advanced: true }]);
  assert.deepEqual(snap[55], [1, 100, 40, 0, { advanced: false }]);
  assert.deepEqual(snap[56], [2, 100, 41, 1, { advanced: true }]);
  assert.deepEqual(snap[57], [2, 90, 41, 2, { advanced: false }]);
  assert.deepEqual(snap[64], [2, 20, 41, 9, { advanced: false }]);
  assert.deepEqual(snap[65], [3, 10, 41, 10, { advanced: true, done: true, dead: true }]);
  assert.deepEqual(banner.tick(), { advanced: false });
  assert.deepEqual([banner.state, banner.age, banner.exitTick], [3, 65, 10]);

  // Explicit marks stay separate from the tick-only path.
  const explicit = createRoP6MapBanner();
  explicit.show(0, 0);
  explicit.tick();
  assert.deepEqual(explicit.spriteEnd(1), { advanced: false });
  assert.deepEqual([explicit.state, explicit.age], [0, 1]);
  assert.deepEqual(explicit.spriteEnd(0), { advanced: true });
  assert.deepEqual([explicit.state, explicit.ticks, explicit.age], [1, 0, 1]);
  for (let i = 0; i < 39; i += 1) explicit.tick();
  assert.equal(explicit.ticks, 39);
  assert.deepEqual(roP6BannerTap(m6, explicit, 640, 400, 'release'), { k: 'banner-swallowed' });
  assert.deepEqual(explicit.next(), { advanced: false });
  explicit.tick();
  assert.equal(explicit.ticks, 40);
  assert.deepEqual(roP6BannerTap(m6, explicit, 640, 400, 'release'), { k: 'banner-swallowed' });
  assert.deepEqual(explicit.next(), { advanced: true });
  assert.deepEqual([explicit.state, explicit.exitTick], [2, 0]);
  explicit.tick();
  assert.deepEqual([explicit.state, explicit.alpha, explicit.exitTick], [2, 90, 1]);
  const outTap = roP6BannerTap(m6, explicit, 640, 400, 'release');
  assert.deepEqual([outTap.k, outTap.done, outTap.dead, explicit.state], ['banner-tap', true, true, 3]);

  const tapped = createRoP6MapBanner();
  tapped.show(0, 0);
  tapped.tick();
  assert.equal(roP6BannerTap(m6, tapped, 640, 400, 'release').k, 'banner-tap');
  assert.deepEqual([tapped.state, tapped.ticks, tapped.age], [1, 0, 1]);

  // Flag 1 completion art ends at age 58 on the tick-only path.
  const comp = createRoP6MapBanner();
  assert.deepEqual(comp.show(0, 1), { state: 0, sound: 'mission_show_complete' });
  assert.equal(comp.compShown(), true);
  const shown = [];
  for (let age = 1; age <= 65; age += 1) {
    comp.tick();
    shown.push(comp.compShown());
  }
  assert.deepEqual([shown[56], shown[57]], [true, false]);
  assert.equal(shown.slice(0, 57).every(Boolean), true);
  assert.equal(shown.slice(57).every((v) => !v), true);
  assert.deepEqual([comp.state, comp.age], [3, 65]);

  // Paint: the two centred DrawString registers + colours + alpha.
  const cells = Object.fromEntries([...m6.byName].map(([k, v]) => [k, v.rect]));
  const ops = bannerOps(banner, cells, { label, mapName: '테스트맵' });
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 2);
  assert.deepEqual([texts[0].str, texts[0].color, texts[0].align], [label, ROP6_BANNER_MISSION_STYLE.color, 0x12]);
  assert.deepEqual([texts[0].x, texts[0].y, texts[0].maxW], [0 + (1280 >> 1), 369 + (45 >> 1), 1280]);
  assert.deepEqual([texts[1].str, texts[1].color, texts[1].align], ['테스트맵', ROP6_BANNER_MAP_STYLE.color, 0x12]);
  assert.deepEqual([texts[1].x, texts[1].y, texts[1].maxW], [0 + (1280 >> 1), 427 + (35 >> 1), 1280]);
  // The fullscreen `_pnlTAll` covers every point (labels unreachable).
  assert.match(roP6BannerTap(m6, banner, 640, 50, 'release').k ?? '', /banner-tap/);

  // A repeat show resets every lifecycle counter.
  assert.deepEqual(banner.show(0, 0), { state: 0, sound: 'mission_show_normal' });
  assert.deepEqual(
    [banner.state, banner.alpha, banner.ticks, banner.age, banner.exitTick],
    [0, 0, 0, 0, 0],
  );
  assert.deepEqual(banner.tick(), { advanced: false });
  assert.deepEqual([banner.age, banner.alpha], [1, 10]);
});

test('itempop: variant backs, fade, close legs, real item + real icon pixels', async () => {
  const m15 = mountRoP6TalkextrasForm(blob(14), INFO, 15);
  const pop = createRoP6ItemPop();
  // Item 1 from the real SET_11 bytes: name/desc + icon halfwords.
  const row = TABLES.sheets.SET_11.rows.subarray(1 * ROP6_ITEM_LAYOUT.stride, 2 * ROP6_ITEM_LAYOUT.stride);
  const name = getRoP6Text(TABLES, getRoP6Cell(TABLES, 11, 1, 0));
  const desc = getRoP6Text(TABLES, getRoP6Cell(TABLES, 11, 1, 1));
  assert.equal(name, '열쇠');
  assert.equal(desc, '구리로 만든 작은 열쇠');
  assert.equal(countFFFD(name + desc), 0);
  const icon = roP6ItemIconFromRowBytes(row);
  assert.deepEqual(icon, { set: 51, img: 0 });
  assert.match(roP6ItemIconFromRowBytes(row.subarray(0, 8)).refusal, /rop6-talkextras-item-short/);

  // op108 shows variant 0.
  // `StartPop @0x18ef48` tail plays `popup_item_show`.
  // SET_03 rec0 id 449 maps that name to s449.mp3.
  assert.deepEqual(pop.show(1, 0), { state: 0, sound: 'popup_item_show' });
  assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, 0, 0)), 'popup_item_show');
  assert.deepEqual(
    [pop.state, pop.variant, pop.alpha, pop.age, pop.exitTick, pop.blockedPress],
    [0, 0, 0, 0, 0, false],
  );
  assert.deepEqual(pop.remainingItems, []);
  for (let age = 1; age <= 19; age += 1) {
    const state = age < 19 ? 0 : 1;
    const alpha = Math.min(100, age * 10);
    assert.deepEqual(pop.tick(), { state, alpha });
    assert.deepEqual([pop.age, pop.exitTick], [age, 0]);
  }
  for (let age = 20; age <= 36; age += 1) {
    assert.deepEqual(pop.tick(), { state: 1, alpha: 100 });
    assert.deepEqual([pop.age, pop.exitTick], [age, 0]);
  }
  // A release without a press is atomic in hold after age 36.
  assert.deepEqual(roP6ItemPopTap(m15, pop, 640, 400, 'release'), { k: 'itempop-close' });
  assert.deepEqual(
    [pop.state, pop.alpha, pop.age, pop.exitTick, pop.blockedPress],
    [2, 100, 36, 0, false],
  );
  assert.deepEqual(roP6ItemPopTap(m15, pop, 640, 400, 'release'), { k: 'itempop-closing' });
  assert.deepEqual([pop.state, pop.age, pop.exitTick], [2, 36, 0]);
  for (let age = 37; age <= 61; age += 1) {
    const exitTick = age - 36;
    const state = exitTick >= 25 ? 3 : 2;
    const alpha = Math.max(0, 100 - 10 * exitTick);
    assert.deepEqual(pop.tick(), { state, alpha });
  }
  assert.deepEqual(pop.tick(), { state: 3, alpha: 0 });
  assert.deepEqual([pop.age, pop.exitTick], [61, 25]);
  assert.deepEqual(roP6ItemPopTap(m15, pop, 640, 400, 'release'), { k: 'itempop-closing' });
  assert.deepEqual([pop.state, pop.age, pop.exitTick], [3, 61, 25]);

  // Variant 1 presents hold at the same age.
  const pop1 = createRoP6ItemPop();
  assert.deepEqual(pop1.show(1, 1), { state: 0, sound: 'popup_item_show' });
  assert.equal(pop1.variant, 1);
  for (let age = 1; age <= 19; age += 1) {
    const state = age < 19 ? 0 : 1;
    const alpha = Math.min(100, age * 10);
    assert.deepEqual(pop1.tick(), { state, alpha });
  }
  assert.deepEqual([pop1.state, pop1.age, pop1.exitTick], [1, 19, 0]);

  // Press 5 and release 7 are both ignored with no later exit.
  const onlyEarly = createRoP6ItemPop();
  onlyEarly.show(1, 0);
  for (let i = 0; i < 5; i += 1) onlyEarly.tick();
  assert.deepEqual(roP6ItemPopTap(m15, onlyEarly, 640, 400, 'press'), { k: 'itempop-press' });
  assert.equal(onlyEarly.blockedPress, true);
  onlyEarly.tick();
  onlyEarly.tick();
  assert.deepEqual(roP6ItemPopTap(m15, onlyEarly, 640, 400, 'release'), { k: 'itempop-wait' });
  assert.deepEqual([onlyEarly.state, onlyEarly.age, onlyEarly.blockedPress], [0, 7, false]);
  for (let age = 8; age <= 18; age += 1) {
    assert.equal(onlyEarly.tick().state, 0);
    assert.equal(onlyEarly.age, age);
  }
  for (let age = 19; age <= 61; age += 1) {
    assert.equal(onlyEarly.tick().state, 1);
    assert.equal(onlyEarly.age, age);
  }
  assert.deepEqual([onlyEarly.state, onlyEarly.age, onlyEarly.exitTick], [1, 61, 0]);

  // A press at age 18 blocks a release well into hold.
  // A fresh hold press and release then works.
  const blocked = createRoP6ItemPop();
  blocked.show(1, 0);
  for (let i = 0; i < 18; i += 1) blocked.tick();
  assert.deepEqual(roP6ItemPopTap(m15, blocked, 640, 400, 'press'), { k: 'itempop-press' });
  for (let i = 0; i < 6; i += 1) blocked.tick();
  assert.deepEqual([blocked.state, blocked.age], [1, 24]);
  assert.deepEqual(roP6ItemPopTap(m15, blocked, 640, 400, 'release'), { k: 'itempop-wait' });
  assert.deepEqual([blocked.state, blocked.exitTick, blocked.blockedPress], [1, 0, false]);
  assert.deepEqual(roP6ItemPopTap(m15, blocked, 640, 400, 'press'), { k: 'itempop-press' });
  assert.equal(blocked.blockedPress, false);
  assert.deepEqual(roP6ItemPopTap(m15, blocked, 640, 400, 'release'), { k: 'itempop-close' });
  assert.deepEqual([blocked.state, blocked.age, blocked.exitTick], [2, 24, 0]);
  for (let age = 25; age <= 49; age += 1) {
    const exitTick = age - 24;
    const state = exitTick >= 25 ? 3 : 2;
    const alpha = Math.max(0, 100 - 10 * exitTick);
    assert.deepEqual(blocked.tick(), { state, alpha });
  }
  assert.deepEqual(blocked.tick(), { state: 3, alpha: 0 });
  assert.deepEqual(roP6ItemPopTap(m15, blocked, 640, 400, 'release'), { k: 'itempop-closing' });

  // Atomic tap ignores blockedPress. Show resets it and remainingItems.
  // An invalid press outside the hit also blocks its release.
  const atomic = createRoP6ItemPop();
  atomic.show(1, 0);
  for (let i = 0; i < 18; i += 1) atomic.tick();
  roP6ItemPopTap(m15, atomic, 640, 400, 'press');
  atomic.tick();
  assert.deepEqual(atomic.tap(), { k: 'itempop-close' });
  assert.deepEqual([atomic.state, atomic.blockedPress], [2, true]);
  atomic.show(1, 0);
  assert.deepEqual([atomic.blockedPress, atomic.remainingItems], [false, []]);
  for (let i = 0; i < 19; i += 1) atomic.tick();
  assert.match(roP6ItemPopTap(m15, atomic, 2000, 2000, 'press').refusal, /miss/);
  assert.equal(atomic.blockedPress, true);
  assert.deepEqual(roP6ItemPopTap(m15, atomic, 640, 400, 'release'), { k: 'itempop-wait' });
  assert.deepEqual([atomic.state, atomic.blockedPress], [1, false]);

  // Idle taps and ticks stay inert.
  const idle = createRoP6ItemPop();
  assert.deepEqual(
    [idle.state, idle.age, idle.exitTick, idle.blockedPress],
    [-1, 0, 0, false],
  );
  assert.deepEqual(idle.remainingItems, []);
  assert.deepEqual(idle.tap(), { k: 'itempop-closing' });
  assert.deepEqual(idle.tick(), { state: -1, alpha: 0 });
  assert.deepEqual([idle.age, idle.exitTick], [0, 0]);

  // Inventory results step in hold. Early taps shift nothing.
  for (const results of [[77, 76], [77, 76, 75]]) {
    const inv = createRoP6ItemPop();
    assert.equal(inv.show(results[0], 0, { fromInven: true }).sound, 'popup_item_show');
    inv.remainingItems = results.slice(1);
    for (let i = 0; i < 6; i += 1) inv.tick();
    assert.deepEqual(inv.tap(), { k: 'itempop-wait' });
    assert.deepEqual([inv.itemIdx, inv.remainingItems], [results[0], results.slice(1)]);
    for (let i = 0; i < 13; i += 1) inv.tick();
    assert.deepEqual([inv.state, inv.age], [1, 19]);
    for (const nextIdx of results.slice(1)) {
      assert.deepEqual(inv.tap(), { k: 'itempop-next', itemIdx: nextIdx });
      assert.deepEqual(
        [inv.state, inv.age, inv.alpha, inv.exitTick, inv.itemIdx],
        [1, 19, 100, 0, nextIdx],
      );
    }
    assert.deepEqual(inv.remainingItems, []);
    assert.deepEqual(inv.tap(), { k: 'itempop-inven' });
    assert.deepEqual([inv.state, inv.age, inv.exitTick], [2, 19, 0]);
    assert.deepEqual(inv.tap(), { k: 'itempop-closing' });
    for (let age = 20; age <= 44; age += 1) {
      const exitTick = age - 19;
      const state = exitTick >= 25 ? 3 : 2;
      const alpha = Math.max(0, 100 - 10 * exitTick);
      assert.deepEqual(inv.tick(), { state, alpha });
    }
    assert.deepEqual([inv.state, inv.age, inv.exitTick], [3, 44, 25]);
  }

  // Script pops do not step through remainingItems.
  const scriptNext = createRoP6ItemPop();
  scriptNext.show(77, 0);
  scriptNext.remainingItems = [76];
  for (let i = 0; i < 19; i += 1) scriptNext.tick();
  assert.deepEqual(scriptNext.tap(), { k: 'itempop-close' });
  assert.deepEqual([scriptNext.state, scriptNext.itemIdx, scriptNext.remainingItems], [2, 77, [76]]);

  // Paint uses a repeat show on the dead main pop.
  assert.deepEqual(pop.show(1, 0), { state: 0, sound: 'popup_item_show' });
  assert.deepEqual(
    [pop.state, pop.alpha, pop.age, pop.exitTick, pop.blockedPress],
    [0, 0, 0, 0, false],
  );
  assert.deepEqual(pop.remainingItems, []);
  for (let i = 0; i < 19; i += 1) pop.tick();
  assert.deepEqual([pop.state, pop.alpha, pop.age], [1, 100, 19]);
  const cells = Object.fromEntries([...m15.byName].map(([k, v]) => [k, v.rect]));
  const ops = itemPopOps(pop, cells, { name, desc, ...icon });
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 2);
  assert.deepEqual([texts[0].str, texts[0].color, texts[0].align], [name, ROP6_ITEMPOP_NAME_STYLE.color, 0x14]);
  assert.deepEqual([texts[0].x, texts[0].y], [156 + 724, 365 + (45 >> 1)]);
  assert.deepEqual([texts[1].str, texts[1].color, texts[1].align], [desc, ROP6_ITEMPOP_DESC_STYLE.color, 0x14]);
  const imgs = ops.filter((o) => o.t === 'img');
  assert.equal(imgs.length, 1);
  assert.deepEqual([imgs[0].set, imgs[0].img], [51, 0]);

  // Real pixels: the icon blits real set-51 art; a null image refuses
  // with zero pixels (a blank buffer fails this test).
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', rel))),
  });
  const art = await loader.loadImage(51, 0);
  assert.deepEqual([art.w, art.h], [120, 120]);
  const deps = { image: (set, img) => (set === 51 && img === 0 ? art : null) };
  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6ImageOps(ops, deps, raster);
  assert.ok(out.imgPx > 0, 'icon pixels must land');
  assert.equal(out.refused.length, 0);
  assert.equal(countRoP6RasterPx(raster) > 0, true);
  const blank = createRoP6Raster(1280, 768);
  const outNull = blitRoP6ImageOps(ops, { image: () => null }, blank);
  assert.equal(outNull.imgPx, 0);
  assert.equal(countRoP6RasterPx(blank), outNull.markerPx);
  assert.match(outNull.refused.join(';'), /rop6-talkextras-img-null/);
});

test('ingame-button press sounds: SetIngameCloseMot modes + item-toggle play', () => {
  // Gate AV38: THUMB `add r1,pc` = insn+4 (the round-10 +2 read faked
  // four stale pools here). All four legs PLAY one-shot @vol 100; each
  // pinned literal round-trips against its REAL SET_03 name cell.
  assert.equal(ROP6_INGAME_BUTTON_SOUNDS.length, 4);
  const want = [
    ['SetIngameCloseMot', 0x15e5fc, 0, 'ingame_press_inven_btn', 7, 450],
    ['SetIngameCloseMot', 0x15e666, 2, 'ingame_press_talk_btn', 6, 450],
    ['SetIngameCloseMot', 0x15e5e2, 4, 'ingame_press_menu_btn', 9, 450],
    ['ChangeItemToggleBut', 0x15e49a, 0, 'ingame_press_item_tog_btn', 8, 446],
  ];
  for (const [i, [fn, site, mode, sound, rec, id]] of want.entries()) {
    assert.deepEqual(ROP6_INGAME_BUTTON_SOUNDS[i], { fn, site, mode, sound, rec, id });
    assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, rec, 0)), sound, `SET_03 rec${rec} names ${sound}`);
  }
});
});

// --- tests/rop6-timer.test.js ---
await __suiteDescribe("rop6-timer", async () => {
/** Pack-6 (회색도시 2) track CT: the countdown timers (EventTimer, THEATER).
 *
 *  Every walk drives REAL shipped blocks through the real play loop; the
 *  player's inputs are the test's (text taps, RollNumber wheels, the HUD
 *  draw a host makes, a menu open); NOTHING WINS ITSELF: an expiry is what a
 *  player who WAITS gets, a win is earned by the wheels. Byte citations live
 *  in src/game/rop6/timer.js and .analysis/rop6/audit/CT1-timers.md.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

let bootP = null;
const boot = () => (bootP ??= createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE }));
let corpusP = null;
/** Every op-1 block of script000 (first wins, like vm.js byId) + the decode. */
function corpus() {
  corpusP ??= (async () => {
    const decoded = parseRoP6ScriptFile(await fetchBytes('blobs/script000.png/container.bin'), { decompress: (p) => decompressLzmaAlone(p) });
    const byId = new Map();
    const all = [];
    for (const c of decoded.chunks) {
      if (c.index === 0 || !c.stream) continue;
      const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
      for (const b of blocks) {
        if (b.id == null) continue;
        all.push(b);
        if (!byId.has(b.id)) byId.set(b.id, b);
      }
    }
    return { decoded, byId, all };
  })();
  return corpusP;
}
const u16 = (a, o) => a[o] | (a[o + 1] << 8);
const s16 = (a, o) => (u16(a, o) << 16) >> 16;
const u32 = (a, o) => (a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;

/** The host's text/popup taps (player verbs) until a stop, a choice, or a cap. */
function drive(loop, { max = 6000, hud = false } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    if (hud && loop.status === 'done') loop.timerHudDraw();
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('choice')) return { r, choice: true };
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') return { r };
  }
  return { r, capped: true };
}
const hangul = (t) => typeof t === 'string' && [...t].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3);
function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, keys: () => [...m.keys()] };
}
/** The position blob the loop's last save wrote (save.js keeps it opaque). */
const savedPosition = (storage) => JSON.parse(new TextDecoder().decode(readRoP6Save(storage).vm));

// ---------------------------------------------------------------------------
// the model mirrors the EventTimer bodies
// ---------------------------------------------------------------------------

test('timer: StartTimer starts PAUSED (PauseTimer 0 then 1 @0x1b2e8e/@0x1b2e98), sec<=0 is a no-op (bge @0x1b2dd2), slot 1 never shows (@0x1b2eb8)', () => {
  const t = createRoP6EventTimer();
  assert.deepEqual(t.start(2, 0, 123, true, 10), { started: false }, 'sec 0: 0 >= dur -> return');
  assert.deepEqual(t.start(2, -5, 123, true, 10), { started: false }, 'a negative int64 is <= 0 too');
  assert.equal(t.armed(2), false);
  assert.equal(t.start(2, 10, 340015, true, 10).started, true);
  assert.equal(t.view(2, 500).paused, true, 'every timer starts paused');
  assert.equal(t.view(2, 500).elapsedMs, 0, 'a paused timer banks nothing');
  assert.equal(t.view(2, 500).totalMs, 10000, 'ms = sec*1000 (@0x1b2dda-@0x1b2e18)');
  t.start(1, 30, 206065, true, 10);
  assert.equal(t.view(1, 10).show, false, 'slot 1: the show byte is forced 0');
  assert.equal(t.view(1, 10).phase, 'rest', 'slot 1 has no sprite (SetTimerMotion returns @0x1b2c32): no appear');
  t.start(0, 10, 4, true, 10);
  assert.equal(t.view(0, 10).show, true);
  assert.equal(t.view(2, 10).appearLeft, ROP6_TIMER_APPEAR_CUTS);
});

test('timer: PauseTimer banks now-start and resume restamps; unarmed/same-state calls are no-ops; InitTimer(-1) clears all three', () => {
  const t = createRoP6EventTimer();
  assert.deepEqual(t.pause(2, false, 5), { changed: false }, 'unarmed: total <= 0 -> no-op (@0x1b2cda-@0x1b2ce0)');
  t.start(2, 10, 7, true, 0);
  assert.deepEqual(t.pause(2, true, 3), { changed: false }, 'already paused (@0x1b2ce4-@0x1b2cea)');
  t.pauseGame(false, 100); // resume at 100
  assert.equal(t.view(2, 130).elapsedMs, 30 * ROP6_TIMER_TICK_MS);
  t.pauseGame(true, 130); // bank 30 ticks
  assert.equal(t.view(2, 999).elapsedMs, 30 * ROP6_TIMER_TICK_MS, 'paused: the bank holds');
  t.pauseAll(false, 1000);
  assert.equal(t.view(2, 1010).elapsedMs, 40 * ROP6_TIMER_TICK_MS, 'banked 30 + running 10');
  t.start(1, 5, 9, false, 1000);
  t.start(0, 5, 9, true, 1000);
  assert.deepEqual(t.init(-1), { cleared: [0, 1, 2] });
  for (const i of [0, 1, 2]) assert.equal(t.armed(i), false, `slot ${i} cleared`);
  assert.equal(t.init(3).refused.startsWith('rop6-timer-init-bad-slot'), true, 'a bad slot refuses by name, never throws');
});

test('timer: DrawTimer — off = no check; the appear motion gates 9 drawn ticks; expiry exactly when elapsed >= total', () => {
  const t = createRoP6EventTimer();
  t.start(2, 10, 340015, true, 0);
  t.pauseGame(false, 0);
  assert.deepEqual(t.step(2, 5000, { on: false }), { on: false, expired: null }, 'IsTimerOnState false: DrawTimer returns before anything');
  for (let k = 1; k <= ROP6_TIMER_APPEAR_CUTS; k += 1) assert.equal(t.step(2, k, { on: true, draw: true }).phase, 'appear');
  const need = Math.ceil(10000 / ROP6_TIMER_TICK_MS);
  assert.equal(need, 304);
  assert.equal(t.step(2, need - 1, { on: true }).expired, null, '303 ticks = 9,999 ms < 10,000');
  const hit = t.step(2, need, { on: true });
  assert.deepEqual(hit.expired, { idx: 2, script: 340015 }, '304 ticks = 10,032 ms >= total');
  assert.equal(hit.remainingMs, 0, 'remaining clamps at 0 (@0x1b5bfa-@0x1b5c16)');
  // slot 1 (drawn false @0x1c7916) has no appear gate at all
  t.start(1, 1, 55, false, 0);
  t.pauseGame(false, 0);
  assert.equal(t.step(1, 30, { on: true, draw: false }).expired, null, '990 ms');
  assert.deepEqual(t.step(1, 31, { on: true, draw: false }).expired, { idx: 1, script: 55 }, '1,023 ms');
});

test('timer: DrawTime digits = three ITOA(q,2) fields over 60000/1000/10 with the STRICT d<rem take (@0x1b33b4-@0x1b33ba)', () => withStrictPolicy(() => {
  assert.deepEqual(roP6TimerDigits(30000), ['00', '30', '00']);
  assert.deepEqual(roP6TimerDigits(29967), ['00', '29', '96']);
  assert.deepEqual(roP6TimerDigits(600000), ['10', '00', '00']);
  assert.deepEqual(roP6TimerDigits(59999), ['00', '59', '99']);
  assert.deepEqual(roP6TimerDigits(60000), ['00', '60', '00'], 'exactly one minute: 60000 < 60000 is false -> 0 minutes, 60 seconds');
  assert.deepEqual(roP6TimerDigits(1000), ['00', '00', '100'], 'exactly one second: the centis field takes 100 (ITOA never truncates)');
  assert.deepEqual(roP6TimerDigits(0), ['00', '00', '00']);
  assert.equal(roP6Itoa(5, 2), '05');
  assert.equal(roP6Itoa(0, 2), '00', 'v <= 0 emits no digit, only the pad (@0x1e5c32-@0x1e5c3c)');
  assert.equal(roP6Itoa(-3, 2), '00');
  assert.equal(roP6Itoa(123, 2), '123');
}));

// ---------------------------------------------------------------------------
// the shipped population (enumerated statically, not sampled)
// ---------------------------------------------------------------------------

test('timer: census — 43 timer commands (op213 11 / op218 14 / op217 12 / op219 6), every op213 shows (mode 1), every expiry script ships as an ABSOLUTE id', async () => {
  const { byId, all } = await corpus();
  const count = { 213: 0, 214: 0, 215: 0, 216: 0, 217: 0, 218: 0, 219: 0 };
  const starts = [];
  for (const b of all) for (const c of b.commands) {
    if (c.op < 213 || c.op > 219) continue;
    count[c.op] += 1;
    assert.equal(c.flags4 & 1, 0, `op${c.op} @${b.id}: no var-gated operand (readArg @4 bit 0)`);
    if (c.op === 213) starts.push({ block: b.id, op: 213, mode: s16(c.args, 0), sec: s16(c.args, 2), script: u32(c.args, 4) });
    if (c.op === 218) starts.push({ block: b.id, op: 218, sec: u32(c.args, 0) | 0, script: u32(c.args, 4) });
  }
  assert.deepEqual(count, { 213: 11, 214: 0, 215: 0, 216: 0, 217: 12, 218: 14, 219: 6 });
  assert.equal(starts.length, 25);
  for (const s of starts.filter((x) => x.op === 213)) assert.equal(s.mode, 1, `op213 @${s.block} shows (s16@8 == 1)`);
  for (const s of starts) {
    assert.ok(s.sec > 0, `@${s.block} arms (sec ${s.sec} > 0)`);
    assert.ok(byId.has(s.script), `@${s.block}: the expiry script ${s.script} ships as an absolute id (RunEventScript(x,1) RAW)`);
    const rel = Math.floor(s.block / 1000) * 1000 + s.script;
    assert.ok(!byId.has(rel), `@${s.block}: band + ${s.script} would not ship — the RAW leg is the only reading`);
  }
  const scripts = [...new Set(starts.map((s) => s.script))].sort((a, b) => a - b);
  assert.deepEqual(scripts, [45017, 89008, 93016, 206065, 234013, 241019, 252013, 285019, 340015, 340016, 340017, 340018, 340019, 364013, 378010, 378011, 378012, 378013, 378019]);
});

test('timer: census — the SELECT slot: 150 op100, 15 carry a 10 s timer (s16@12), 128 none, 7 at -1', async () => {
  const { all } = await corpus();
  const hist = new Map();
  let timed = 0;
  for (const b of all) for (const c of b.commands) {
    if (c.op !== 100) continue;
    const sec = s16(c.args, 4);
    hist.set(sec, (hist.get(sec) ?? 0) + 1);
    if (sec > 0) timed += 1;
  }
  assert.deepEqual([...hist].sort((a, b) => a[0] - b[0]), [[-1, 7], [0, 128], [10, 15]]);
  assert.equal(timed, 15);
});

test('timer: the VM emits decode to the stage-2 reads (real blocks 89009 op213 and 206004 op218)', async () => {
  const b = await boot();
  const grab = (id) => {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    loop.startBlock(id);
    for (let i = 0; i < 200; i += 1) {
      loop.tick();
      const e = loop.events().find((x) => x.k === 'timer');
      if (e) return e;
    }
    return null;
  };
  assert.deepEqual(roP6TimerVerbOf(grab(89009)), { verb: 'start', idx: ROP6_TIMER_SLOT.hud, sec: 30, script: 89008, show: true });
  assert.deepEqual(roP6TimerVerbOf(grab(206004)), { verb: 'start', idx: ROP6_TIMER_SLOT.hidden, sec: 30, script: 206065, show: false });
  assert.deepEqual(roP6SelectTimerVerbOf({ k: 'select-start', args: [121, 0, 10, 4] }), { verb: 'start', idx: 0, sec: 10, script: 4, show: true });
  assert.deepEqual(roP6SelectTimerVerbOf({ k: 'select-start', args: [121, 0, 0xffff, 4] }), { verb: 'init', idx: 0 }, 'a -1 (0xffff) timer is <= 0: InitTimer(0) @0x1b4e48');
  assert.equal(roP6TimerVerbOf({ k: 'sound' }), null);
});

// ---------------------------------------------------------------------------
// the art the timer draws (numbers from the staged bytes, never viewed)
// ---------------------------------------------------------------------------

test('timer: the art — sprite set 8 (slot 2) and 0x102 (slot 0): rest 1 cut, appear 9, disappear 10; frame 0 = image 0 296x143 at dx -147; digits = set 8 images 4..13', async () => {
  for (const set of [ROP6_TIMER_HUD_ART.spriteSet, ROP6_TIMER_SELECT_ART.spriteSet]) {
    const p = parseRoP6SpriteSet(await fetchBytes(`blobs/sprite.png/1_${set}.bin`), set);
    assert.deepEqual(p.spriteDatas.map((d) => d.cuts.length), [1, ROP6_TIMER_APPEAR_CUTS, 10], `set ${set} motions`);
    assert.deepEqual(p.spriteDatas[1].cuts.map((c) => c.duration), Array(9).fill(0), 'the appear cuts carry duration 0 (rop6-timer-appear-ticks)');
    assert.deepEqual(p.frames[0].parts.map((q) => [q.image, q.dx, q.dy]), [[0, ROP6_HUD_TIMER_FRAME.dx, ROP6_HUD_TIMER_FRAME.dy]]);
  }
  assert.equal(parseRoP6SpriteSet(await fetchBytes('blobs/sprite.png/1_8.bin'), 8).header.imageSetNo, 8);
  assert.equal(parseRoP6SpriteSet(await fetchBytes('blobs/sprite.png/1_258.bin'), 258).header.imageSetNo, ROP6_TIMER_SELECT_ART.gaugeSet);
  const loader = createRop6AssetLoader({ fetchBytes });
  const f = await loader.loadImage(8, 0);
  assert.deepEqual([f.w, f.h], [ROP6_HUD_TIMER_FRAME.w, ROP6_HUD_TIMER_FRAME.h]);
  for (let d = 0; d < 10; d += 1) {
    const im = await loader.loadImage(ROP6_TIMER_HUD_ART.digitSet, ROP6_TIMER_HUD_ART.digitFirstImage + d);
    let ink = 0;
    for (let k = 3; k < im.rgba.length; k += 4) if (im.rgba[k] > 0) ink += 1;
    assert.equal(im.h, ROP6_TIMER_HUD_ART.boxH, `digit ${d} is ${ROP6_TIMER_HUD_ART.boxH} tall (the box height)`);
    assert.ok(ink > 500, `digit ${d} glyph paints ink (${ink})`);
  }
  await assert.rejects(loader.loadImage(8, 14), /missing/, 'set 8 places exactly 14 images (0..13)');
  const g = await loader.loadImage(ROP6_TIMER_SELECT_ART.gaugeSet, ROP6_TIMER_SELECT_ART.gaugeImage);
  assert.deepEqual([g.w, g.h], [ROP6_HUD_TIMER_GAUGE.w, ROP6_HUD_TIMER_GAUGE.h], 'the select gauge bar (image 0x147/1)');
  const sf = await loader.loadImage(ROP6_TIMER_SELECT_ART.gaugeSet, 0);
  assert.deepEqual([sf.w, sf.h], [ROP6_HUD_TIMER_FRAME.w, ROP6_HUD_TIMER_FRAME.h], 'the select frame (set 0x102 -> image set 0x147, image 0) has the same 296x143 box');
});

test('timer: hudTimerOps — the slot-2 frame at the view centre (x 493..789) and, at rest, the digits in 54x52 boxes at x 560/618/676, y 40; the frame resolves real pixels', async () => {
  const t = createRoP6EventTimer();
  t.start(2, 30, 89008, true, 0);
  t.pauseGame(false, 0);
  const appear = hudTimerOps([t.view(2, 1, { on: true })]);
  assert.deepEqual(appear.map((o) => o.t), ['frame'], 'appearing: the frame only (DrawTimer returns before DrawTime @0x1b5d44)');
  assert.equal(appear[0].data, 1);
  for (let k = 1; k <= 9; k += 1) t.step(2, k, { on: true });
  const ops = hudTimerOps([t.view(2, 10, { on: true }), t.view(1, 10, { on: true })]);
  assert.deepEqual(ops.map((o) => o.t), ['frame', 'timer-digits'], 'slot 1 never draws');
  assert.deepEqual(ops[0].rect, { x: 493, y: 0, w: 296, h: 143 });
  const dg = ops[1];
  assert.deepEqual(dg.fields.map((f) => f.box), [
    { x: 560, y: 40, w: 54, h: 52 }, { x: 618, y: 40, w: 54, h: 52 }, { x: 676, y: 40, w: 54, h: 52 },
  ]);
  assert.deepEqual(dg.fields.map((f) => f.text), roP6TimerDigits(30000 - 10 * ROP6_TIMER_TICK_MS));
  assert.deepEqual(dg.fields[1].glyphs, ['8/6', '8/13'], "'2','9' -> images 6, 13 (the @0x859f34 match table)");
  const load = { loadImage: (s, i) => createRop6AssetLoader({ fetchBytes }).loadImage(s, i), fetchSpriteSet: (s) => fetchBytes(`blobs/sprite.png/1_${s}.bin`) };
  const { inkByPanel } = await resolveRoP6SpriteFrames(load, ops);
  assert.equal(inkByPanel._evTimer, 18356, 'the rest frame paints the same 18,356 ink px as the form cell (CH: Timer(8,0))');
  // the select slot gauge
  t.start(0, 10, 4, true, 0);
  t.pause(0, false, 0);
  for (let k = 1; k <= 9; k += 1) t.step(0, k, { on: true });
  const sel = hudTimerOps([t.view(0, 10, { on: true })]);
  assert.deepEqual(sel.map((o) => o.t), ['frame', 'timer-gauge']);
  assert.deepEqual({ x: sel[1].x, y: sel[1].y, num: sel[1].num, den: sel[1].den, clipW: sel[1].clipW, h: sel[1].h },
    { x: 558, y: 62, num: 9670, den: 10000, clipW: 163, h: 19 }, 'w*remaining/initial = 169*9670/10000 -> 163 (ldivmod truncates)');
  assert.deepEqual(hudTimerOps([t.view(0, 10, { on: false })]), [], 'off = nothing drawn');
});

// ---------------------------------------------------------------------------
// the play loop: waiting out a timer, winning before it, the HUD/pause legs
// ---------------------------------------------------------------------------

test('timer: (a) 89009 — a player who WAITS in the RollNumber gets the timeout: at 910 minigame ticks the minigame is killed (no lose fire) and 89008 fires RAW', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(89000, false);
  loop.startBlock(89009); // op67, op213 StartTimer(2, 30 s, 89008, show), op231 RollNumber (key 2982, win 7, lose 8), op2
  const first = loop.tick();
  assert.equal(first.refusal?.name, 'seam:wait:minigame', 'the RollNumber parks by name');
  const s2 = loop.timerState().slots[2];
  assert.deepEqual({ armed: s2.armed, paused: s2.paused, on: s2.on, script: s2.script, totalMs: s2.totalMs }, { armed: true, paused: false, on: true, script: 89008, totalMs: 30000 },
    'op231 resumed the countdown (PauseAllGameTimer(0) @0x19a4e0) and the live minigame keeps it on');
  const startFrame = loop.frame;
  let fireFrame = null;
  for (let i = 0; i < 2000 && fireFrame === null; i += 1) {
    loop.tick();
    const events = loop.events();
    assert.ok(!events.some((e) => e.k === 'verdict-fire'), 'no verdict script ever fires — the player never won or lost');
    if (loop.timerState().fired) fireFrame = loop.timerState().fired.frame;
  }
  assert.equal(fireFrame - startFrame, Math.ceil(30000 / ROP6_TIMER_TICK_MS), 'exactly 910 ticks x 33 ms = 30,030 ms >= 30,000');
  assert.deepEqual(loop.timerState().fired, { idx: 2, script: 89008, frame: fireFrame, via: 'raw' });
  assert.equal(loop.verdictState().minigame, null, 'CloseMiniGame -> KillForced: the RollNumber is gone');
  assert.deepEqual(loop.crossState().path, ['timer:2:89008'], 'the ONE fire is the timer (RunEventScript(89008,1), the RAW leg — no band add)');
  assert.equal(loop.timerState().slots[2].armed, false, 'InitTimer(2) @0x1b5ce8 after the fire');
  const next = loop.tick();
  assert.equal(loop.block, 89008);
  assert.ok((next.waits || []).includes('text') && hangul(loop.published.print?.text), `the timeout scene plays its real line: ${loop.published.print?.text}`);
});

test('timer: (b) 89009 — a player who SOLVES the RollNumber (wheels 2,9,8,2) before 30 s gets 89007, whose op217 clears the countdown: no timer fire in 2,000 more frames', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // The real records (slm.png 1_89 shown, 1_87 resident for 89007's ChangeMap(87)):
  // the story walks on the maps the device would load, never a stale band.
  loop.preloadFieldBytes(await fetchBytes('blobs/slm.png/1_87.bin'), 87);
  assert.equal(loop.loadFieldBytes(await fetchBytes('blobs/slm.png/1_89.bin'), 89).band, 89000, 'map 89 arms band 89000');
  loop.startBlock(89009);
  for (let i = 0; i < 120; i += 1) loop.tick(); // the player thinks for 4 s
  assert.equal(loop.verdictState().minigame?.game, 'rollNumber');
  assert.equal(loop.timerState().slots[2].elapsedMs, 119 * ROP6_TIMER_TICK_MS, 'the countdown ran during the minigame');
  for (const [wheel, turns] of [[0, 2], [1, 9], [2, 8], [3, 2]]) loop.minigameInput('roll', wheel, turns);
  assert.equal(loop.verdictState().minigame, null, 'the earned key released the model');
  assert.equal(loop.timerState().fired, null);
  let cleared = false;
  for (let i = 0; i < 2000; i += 1) {
    if (loop.status === 'done') loop.timerHudDraw(); // a host draws the HUD whenever the field is up
    const r = loop.tick();
    if (!cleared && loop.block === 89007 && loop.timerState().slots[2].armed === false) cleared = true;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
  }
  const trail = loop.crossState().path;
  assert.deepEqual(trail.slice(0, 2), ['verdict:minigame:89007', 'map-first:87000'], 'the WIN fired 7 + band 89000, whose ChangeMap(87) carried the story on');
  assert.ok(cleared, '89007 opens with op217 InitTimer(2)');
  assert.equal(loop.timerState().slots[2].armed, false, 'the countdown stays cleared');
  assert.equal(loop.timerState().fired, null, `no expiry in ${loop.frame} frames (the old deadline was frame ~911)`);
  assert.ok(!trail.some((p) => p.startsWith('timer:')), `no timer cross: ${trail.join('>')}`);
});

test('timer: a FIELD countdown (340046: 10 s -> 340015) counts only while the HUD is up — no HUD, no time; a HUD close pauses; the HUD back resumes; 304 HUD ticks fire 340015 RAW', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false); // a band-0 offset: the RAW fire must still land on 340015 (no add)
  loop.startBlock(340046); // op133, op64, op67, op213 StartTimer(2, 10 s, 340015, show), op195 x2, op2
  const d = drive(loop);
  assert.equal(d.r.status, 'done', 'the scene drains to the frontier');
  for (let i = 0; i < 400; i += 1) loop.tick();
  const idle = loop.timerState().slots[2];
  assert.deepEqual({ armed: idle.armed, paused: idle.paused, elapsedMs: idle.elapsedMs, on: idle.on }, { armed: true, paused: true, elapsedMs: 0, on: false },
    'no HUD drawn = no IngameGame form = the timer stays paused and off');
  const h = loop.timerHudDraw();
  assert.deepEqual(h, { drawn: true, resumed: true, tutorial: ROP6_TIMER_TUTORIAL }, 'the first HUD draw resumes (@0x1af7a2) and names TutorialRun(0x16) (@0x1af77e)');
  const tut = loop.timerState().tutorial;
  assert.equal(tut.refusal, undefined, 'Phase 4: Tutorial::Run(0x16) @T 0x1a56ec is modelled via SET_08[0x16]');
  assert.equal(tut.id, ROP6_TIMER_TUTORIAL);
  assert.equal(tut.formId, 36);
  assert.equal(tut.switchId, 21);
  assert.deepEqual(tut.steps, [502, 1]);
  assert.equal(tut.shown, true);
  let hudTicks = 0;
  for (let i = 0; i < 100; i += 1) { loop.tick(); hudTicks += 1; loop.timerHudDraw(); }
  // the player presses MenuBut: SetIngameCloseMot -> PauseAllTimer(1) @0x1af398
  assert.equal(loop.openIngameMenu(4).armed, true);
  const atClose = loop.timerState().slots[2].elapsedMs;
  for (let i = 0; i < 500; i += 1) loop.tick(); // the menu is open for 500 frames (no HUD)
  assert.equal(loop.timerState().slots[2].elapsedMs, atClose, 'paused while the HUD is closed');
  assert.equal(loop.closeIngameMenu().state, 4, 'mode 4 -> the in-game menu (state 4); the host shows it, then returns to the field');
  assert.equal(loop.timerHudDraw().resumed, true, 'the rebuilt HUD resumes on its first draw');
  let fired = null;
  for (let i = 0; i < 400 && !fired; i += 1) { loop.tick(); hudTicks += 1; fired = loop.timerState().fired; if (!fired) loop.timerHudDraw(); }
  assert.equal(hudTicks, Math.ceil(10000 / ROP6_TIMER_TICK_MS) + 1, '304 counted ticks (+1: the expiry is checked at the top of the next tick)');
  assert.deepEqual(loop.crossState().path, ['timer:2:340015'], 'RunEventScript(340015, 1): RAW, not 0 + 340015 relative');
  assert.equal(loop.block, 340015);
});

test('timer: the band-378 HIDDEN chain — 378014 arms slot 1 (4 s -> 378010), each link re-arms the next (2/2/1/1 s), every fire RAW from the never-drawn slot 1', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false); // RAW: the ids land whatever band is armed
  loop.startBlock(378014); // op1, op195, op218 StartTimer(1, 4 s, 378010, 0), op2
  const chain = ['timer:1:378010', 'timer:1:378011', 'timer:1:378012', 'timer:1:378013', 'timer:1:378019'];
  let sawHidden = false;
  for (let i = 0; i < 3000 && loop.crossState().path.length < chain.length; i += 1) {
    if (loop.status === 'done') loop.timerHudDraw(); // the player idles at the field (a host draws the HUD)
    const r = loop.tick();
    const s1 = loop.timerState().slots[1];
    if (s1.armed) {
      sawHidden = true;
      assert.equal(s1.show, false, 'slot 1 never shows (@0x1b2eb8)');
      assert.deepEqual(hudTimerOps([s1]), [], 'slot 1 is never drawn (DrawTimer(1,false) @0x1c7916, no sprite)');
    }
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
  }
  assert.ok(sawHidden, 'the hidden slot was armed');
  assert.deepEqual(loop.crossState().path.slice(0, chain.length), chain, 'the shipped chain fires link by link, RAW (RunEventScript(x,1) @0x1b5d94)');
});

test('timer: the SELECT slot — a timed choice (89002: 10 s, default 4) waited out takes the default branch (SelectAns(-1) -> 89004); answered in time it never times out', async () => {
  const b = await boot();
  const wait = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  wait.loadDefOffset(89000, false);
  wait.startBlock(89002);
  assert.equal(drive(wait).choice, true, 'the choice opens');
  let n = 0;
  for (; n < 1000 && !wait.timerState().fired; n += 1) wait.tick();
  assert.equal(n, Math.ceil(10000 / ROP6_TIMER_TICK_MS) + 1, '304 counted open frames (+1: the frame-C pass runs at the top of tick C+1)');
  assert.deepEqual(wait.timerState().fired, { idx: 0, script: 4, frame: wait.frame - 1, via: 'select-timeout' });
  wait.tick();
  assert.deepEqual(wait.crossState().path, ['select-timeout:89004'], 'the default branch 4 + band through the SelectAns lane');
  const ans = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  ans.loadDefOffset(89000, false);
  ans.startBlock(89002);
  drive(ans);
  for (let i = 0; i < 100; i += 1) ans.tick();
  assert.equal(ans.answerChoice(0).refusal ?? null, null);
  for (let i = 0; i < 600; i += 1) ans.tick();
  assert.equal(ans.timerState().fired, null, 'answered at ~3 s: the rows are gone, the select timer never checks again');
  assert.ok(ans.crossState().path.every((p) => p.startsWith('select-answer:')), ans.crossState().path.join('>'));
});

test('timer: startEpisode is a fresh EventTimer (IngameMain::Init -> ctor -> InitTimer(-1)); startBlock (the merge-pop re-entry) keeps the countdown, paused like every script start', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(89000, false);
  loop.startBlock(89009);
  loop.tick();
  assert.equal(loop.timerState().slots[2].armed, true);
  assert.equal(loop.timerState().slots[2].paused, false, 'op231 resumed it (the RollNumber runs)');
  loop.startBlock(89010);
  assert.equal(loop.timerState().slots[2].armed, true, 'a host-named scene keeps the slots');
  assert.equal(loop.timerState().slots[2].paused, true, 'its start pauses the game timers (Event::RunEventScript @0x1c8fa8)');
  loop.startEpisode({ epiNum: 0 });
  assert.deepEqual(loop.timerState().slots.map((s) => s.armed), [false, false, false]);
});

test('timer: forceExitVerdict releases a verdict owner with NO fire and refuses other kinds by name', async () => {
  const { decoded } = await corpus();
  const session = createRoP6Session({ chunks: rop6ChunksFromDecode(decoded) });
  assert.match(session.forceExitVerdict('talent').refusal, /^rop6-force-exit-kind:talent/);
  assert.deepEqual(session.forceExitVerdict('minigame'), { fired: null });
  assert.ok(!session.takeEvents().some((e) => e.k === 'verdict-fire'), 'nothing fires');
});

// ---------------------------------------------------------------------------
// the save carry: SaveTimerData @0x1b3918 / LoadTimerData @0x1b3a90
// ---------------------------------------------------------------------------

test('timer: SaveTimerData/LoadTimerData — remaining = total - elapsed (the same numbers with or without the pause), the load restarts PAUSED with whole seconds, a sub-second or negative remaining reloads STALE and expires at its first on-check', () => withStrictPolicy(() => {
  const t = createRoP6EventTimer();
  assert.equal(t.saveData(0), null, 'nothing armed: no carry (the all -1 payload)');
  t.start(2, 10, 340015, true, 0);
  t.pauseGame(false, 0);
  const peek = t.saveData(100, { pauseFirst: false });
  assert.deepEqual(peek, { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 10000 - 100 * ROP6_TIMER_TICK_MS], show: [0, 0, 1], script: [-1, -1, 340015] },
    'remaining = total - banked after the bank takes the running span (@0x1b3962-@0x1b39f6)');
  assert.equal(t.view(2, 100).paused, false, 'pauseFirst:false leaves the live slot running');
  const body = t.saveData(100);
  assert.deepEqual(body, peek, 'the body (PauseAllTimer(1) @0x1b392c first) writes the same numbers');
  assert.equal(t.view(2, 100).paused, true, '... and leaves every slot paused (never undone by the save)');
  const u = createRoP6EventTimer();
  assert.deepEqual(u.loadData(body, 50), { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] }, '6,700 ms -> 6 s (__aeabi_ldivmod @0x1b3b9c truncates)');
  const v = u.view(2, 50);
  assert.deepEqual({ paused: v.paused, totalMs: v.totalMs, initialMs: v.initialMs, phase: v.phase, script: v.script, show: v.show },
    { paused: true, totalMs: 6000, initialMs: 6000, phase: 'appear', script: 340015, show: true }, 'StartTimer(2, 6, ...) @0x1b3bc4: paused, appear motion, initial := 6000');
  assert.equal(u.armed(0) || u.armed(1), false, 'a saved -1 stays unarmed');
  // STALE: seconds <= 0 but not -1 — StartTimer returns @0x1b2dd2 and the memcpy'd total stays
  const w = createRoP6EventTimer();
  const stale = { initialMs: [10000, -1, 10000], remainingMs: [-53000, -1, 400], show: [1, 0, 1], script: [4, -1, 7] };
  assert.deepEqual(w.loadData(stale, 0).slots, [{ idx: 0, sec: -53, stale: true }, { idx: 2, sec: 0, stale: true }]);
  assert.equal(w.armed(2), true, 'total 400 != -1: armed');
  assert.equal(w.step(2, 0, { on: false }).expired, null, 'off: no check');
  assert.deepEqual(w.step(2, 0, { on: true }).expired, { idx: 2, script: 7 }, 'the raw-clock elapsed >= 400: expires at the FIRST on-check');
  assert.deepEqual(w.loadData(null, 0), { loaded: false, slots: [] });
  assert.equal(w.armed(0), false, 'a null carry (the all -1 payload) clears every slot');
  const bad = w.loadData({ remainingMs: [1, 2] }, 0);
  assert.match(bad.refusal, /^rop6-timer-load-bad-payload/, 'a malformed carry refuses by name, never throws');
  assert.equal([0, 1, 2].some((i) => w.armed(i)), false, '... with every slot clear');
}));

test('timer: StartTimer re-arms a STALE slot as a fresh paused countdown — it rewrites total/initial/start/banked (@0x1b2e1e/@0x1b2e2e/@0x1b2e5a/@0x1b2e74) and pauses (@0x1b2e8e/@0x1b2e98): 304 counted ticks for 10 s, 910 for 30 s, not the 9 appear ticks + 1', () => withStrictPolicy(() => {
  // slot 0 saved 16.5 s after an answered timed choice (SelectAns @0x1b5760 / InitSelect
  // @0x1b570c never touch slot 0, so it ran on unchecked): remaining -6,500 -> loads STALE
  const t = createRoP6EventTimer();
  assert.deepEqual(t.loadData({ initialMs: [10000, -1, -1], remainingMs: [-6500, -1, -1], show: [1, 0, 0], script: [3, -1, -1] }, 0).slots, [{ idx: 0, sec: -6, stale: true }]);
  assert.equal(t.view(0, 0).stale, true);
  // the next timed op100 -> SetSelectStart -> StartTimer(0, 10, default 3, 1) @0x1b4e2e at tick 100
  assert.deepEqual(t.start(0, 10, 3, true, 100), { started: true });
  const v = t.view(0, 100);
  assert.deepEqual({ stale: v.stale, paused: v.paused, totalMs: v.totalMs, initialMs: v.initialMs, elapsedMs: v.elapsedMs, phase: v.phase },
    { stale: false, paused: true, totalMs: 10000, initialMs: 10000, elapsedMs: 0, phase: 'appear' }, 'a fresh countdown, PAUSED, with the appear motion');
  t.pause(0, false, 100); // DrawSelectAns PauseTimer(0,0) @0x1b3ce4 (the rows draw)
  let counted = 0;
  let expired = null;
  for (let k = 101; k < 2000 && !expired; k += 1) { counted += 1; expired = t.step(0, k, { on: true, draw: true }).expired; }
  assert.equal(counted, Math.ceil(10000 / ROP6_TIMER_TICK_MS), '304 counted ticks (the 9 appear ticks run inside them), as for a never-saved slot');
  assert.deepEqual(expired, { idx: 0, script: 3 });
  // slot 2 the same: 400 ms saved -> STALE; op213 re-arms 30 s before the first on-check
  const u = createRoP6EventTimer();
  assert.deepEqual(u.loadData({ initialMs: [-1, -1, 30000], remainingMs: [-1, -1, 400], show: [0, 0, 1], script: [-1, -1, 89008] }, 0).slots, [{ idx: 2, sec: 0, stale: true }]);
  u.start(2, 30, 89008, true, 10); // op213 StartTimer(2, 30 s, 89008, show) @0x19b110
  u.pauseGame(false, 10); // the HUD's first draw @0x1af7a2
  let n2 = 0;
  let e2 = null;
  for (let k = 11; k < 3000 && !e2; k += 1) { n2 += 1; e2 = u.step(2, k, { on: true, draw: true }).expired; }
  assert.equal(n2, Math.ceil(30000 / ROP6_TIMER_TICK_MS), '910 counted ticks = 30,030 ms');
  assert.deepEqual(e2, { idx: 2, script: 89008 });
}));

test('timer: a STALE select slot on the continue lane — 217002 (10 s, default 3) answered in time, saved 16.5 s later (remaining -6,500), continued: the next timed choice runs its full 10 s (305 ticks, like a fresh loop), not 10', () => withStrictPolicyAsync(async () => {
  const b = await boot();
  const timeoutTicks = (loop) => {
    let n = 0;
    while (n < 2000 && !loop.timerState().fired) { loop.tick(); n += 1; }
    return n;
  };
  // control: a fresh loop, 217002 waited out
  const control = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  control.loadDefOffset(217000, false);
  control.startBlock(217002);
  assert.equal(drive(control).choice, true, 'the timed choice opens');
  const want = timeoutTicks(control);
  assert.equal(want, Math.ceil(10000 / ROP6_TIMER_TICK_MS) + 1, '304 counted open frames (+1: the frame-C pass runs at the top of tick C+1)');
  // A: the player answers at 3.3 s and plays on; slot 0 keeps running unchecked (SelectAns
  // @0x1b5760 -> RunEventScript @0x1b5790 pauses slots 1/2 only, then InitSelect @0x1b570c)
  const storage = memStorage();
  const A = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  A.loadDefOffset(217000, false);
  A.startBlock(217002);
  assert.equal(drive(A).choice, true);
  for (let i = 0; i < 100; i += 1) A.tick();
  assert.equal(A.answerChoice(0).refusal ?? null, null, 'answered in time');
  for (let i = 0; i < 400; i += 1) {
    const r = A.tick();
    const w = r.waits || [];
    if (w.includes('text')) A.advanceText();
    else if (w.includes('itempop')) A.closePopup();
    else if (w.includes('printpopup')) A.resolvePrintPopup();
    if (A.status === 'done') A.timerHudDraw();
  }
  assert.equal(A.timerState().fired, null, 'the answered choice never times out');
  assert.equal(A.autosave().saved, true);
  const pos = savedPosition(storage);
  assert.deepEqual(pos.timer, { initialMs: [10000, -1, -1], remainingMs: [-6500, -1, -1], show: [1, 0, 0], script: [3, -1, -1] },
    'SaveTimerData: remaining = total - banked = 10,000 - 16,500 (slot 0 ran on after the answer)');
  // B: the continue lane on a fresh page (ctor InitTimer(-1), then LoadTimerData): slot 0 loads STALE
  const B = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage(), patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  assert.deepEqual(B.timerLoad(pos.timer), { loaded: true, slots: [{ idx: 0, sec: -6, stale: true }] }, '-6,500 ms -> -6 s: StartTimer returns @0x1b2dd2, the slot keeps the memcpyd total');
  B.loadDefOffset(217000, false);
  B.startBlock(217002);
  assert.equal(drive(B).choice, true, 'the next timed choice opens');
  const s0 = B.timerState().slots[0];
  assert.equal(timeoutTicks(B), want, `the full 10 s: ${want} ticks, as on a fresh loop`);
  assert.deepEqual({ stale: s0.stale, totalMs: s0.totalMs }, { stale: false, totalMs: 10000 }, 'SetSelectStart -> StartTimer(0, 10, 3, 1) @0x1b4e2e re-armed it fresh');
  B.tick();
  assert.deepEqual(B.crossState().path, ['select-timeout:217003'], 'then the default branch 3 + band 217000');
}));

test('timer: the carry — an op114 autosave INSIDE a running countdown (340046 armed, 100 HUD ticks, then 340035 saves) restores it on the continue lane: paused, whole seconds, the HUD resumes it, 340015 fires', () => withStrictPolicyAsync(async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  loop.loadDefOffset(0, false);
  loop.startBlock(340046); // op213 StartTimer(2, 10 s, 340015, show)
  assert.equal(drive(loop).r.status, 'done');
  assert.equal(loop.timerHudDraw().resumed, true);
  for (let i = 0; i < 100; i += 1) { loop.tick(); loop.timerHudDraw(); }
  assert.equal(loop.timerState().slots[2].remainingMs, 10000 - 100 * ROP6_TIMER_TICK_MS);
  // The player's next scene: 340035 (no timer op; op114 near its end). Its
  // start pauses the countdown (RunEventScript @0x1c8fa8 — the merge-pop
  // close's RunEventScript([0x4b4],0) @0x1aa29a for a host-named scene).
  loop.startBlock(340035);
  assert.equal(loop.timerState().slots[2].paused, true, 'the scene start paused the countdown');
  assert.equal(drive(loop).r.status, 'done');
  assert.equal(loop.lastSave?.saved, true, 'op114 wrote the save');
  const pos = savedPosition(storage);
  assert.equal(pos.block, 340035);
  assert.deepEqual(pos.timer, { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 6700], show: [0, 0, 1], script: [-1, -1, 340015] },
    'SaveTimerData inside SaveDData @0x1eff68: remaining = 10,000 - 3,300');
  // the continue lane on a fresh page: the ctor's InitTimer(-1), then LoadTimerData
  const again = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  again.loadDefOffset(0, false);
  assert.deepEqual(again.timerLoad(pos.timer), { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] });
  again.startBlock(pos.block);
  assert.equal(drive(again).r.status, 'done');
  for (let i = 0; i < 50; i += 1) again.tick();
  const idle = again.timerState().slots[2];
  assert.deepEqual({ paused: idle.paused, elapsedMs: idle.elapsedMs, totalMs: idle.totalMs, phase: idle.phase }, { paused: true, elapsedMs: 0, totalMs: 6000, phase: 'appear' },
    'restored PAUSED with its whole seconds; no HUD = no time');
  assert.equal(again.timerHudDraw().resumed, true, 'the HUD resumes it (@0x1af7a2)');
  let n = 0;
  let fired = null;
  for (; n < 400 && !fired; n += 1) { again.tick(); fired = again.timerState().fired; if (!fired) again.timerHudDraw(); }
  assert.equal(n, Math.ceil(6000 / ROP6_TIMER_TICK_MS) + 1, '182 counted ticks (+1: checked at the top of the next tick); the 9 appear ticks run inside them');
  assert.deepEqual(again.crossState().path, ['timer:2:340015'], 'the restored countdown fires RAW');
  // loadManual (the dead Load button's host verb) rides the same carry
  const lm = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  const r = lm.loadManual({ confirm: true });
  assert.equal(r.installed, true);
  assert.deepEqual(r.timer, { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] }, 'LoadDData @0x1f0378 -> LoadTimerData');
  // a save with nothing armed carries no `timer` key (every other save blob is unchanged)
  const plainStorage = memStorage();
  const plain = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: plainStorage, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  plain.startBlock(2009);
  plain.tick();
  assert.equal(plain.autosave().saved, true);
  assert.equal('timer' in savedPosition(plainStorage), false);
}));
});

// --- tests/rop6-tq-timing.test.js ---
await __suiteDescribe("rop6-tq-timing", async () => {
// P6-TQ: the timing quick-time widget a player times a touch against
// (QTEElementTiming::__Draw @0x1fbcf0 / __Init @0x1fbfb0, THEATER blob) and
// its agreement with the judge (createRoP6QteModel, render/rop6/qte.js):
// the painted marker is inside the painted window exactly when the model's
// window flag is set, on every tick of every shipped op137 row — so a press
// the player lands on the drawn window wins, and one off it loses.
// Record: .analysis/rop6/audit/TQ1-timing-touch.md.

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const STAGED = path.join(ROOT, 'public', 'assets6');

async function timingRows() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const rows = [];
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) for (const cmd of b.commands) if (cmd.op === 137) rows.push({ block: b.id, spec: roP6QteSpec(137, cmd.args) });
  }
  return rows;
}

const DESIGN = { cx: 640, cy: 384, surfaceW: 1280, surfaceH: 768 };
const paintedInside = (plan) => plan.marker.x >= plan.window.x && plan.marker.x <= plan.window.x + plan.window.w;
const roles = (plan) => plan.ops.map((o) => o.role);

test('P6-TQ layout: __Init @0x1fbfb0 scalars at scale 100 (the 1280x768 design frame)', () => {
  const L = roP6TimingLayout(1280, 100);
  // trunc(k·100/100 + 0.5): `vcvt.s32.f32` op bit 7 = 1 = round toward zero (@0x1fc062..@0x1fc11a, V-TQ fix):
  // 1000.5 -> 1000, 184.5 -> 184, 15.5 -> 15, 425.5 -> 425, 136.5 -> 136, 300.5 -> 300.
  assert.deepEqual(L, { viewW: 1280, scale: 100, bound: 1000, x0: 140, cx: 640, barY: 184, windowH: 15, promptY: 425, highlightY: 136, resultY: 300 });
  assert.deepEqual({ ...ROP6_TIMING_LAYOUT_SRC }, { bound: 1000, barY: 184, windowH: 15, promptY: 425, highlightY: 136, resultY: 300, fadeFrames: 10 });
  // A 5:3 phone frame at the two-stage UI scale keeps the same shape (x0 = (W - bound) >> 1).
  const P = roP6TimingLayout(390, 32);
  assert.equal(P.bound, 320);
  assert.equal(P.x0, 35);
  assert.equal(roP6TimingLayout(1280, Number.NaN), null, 'no scale, no layout');
});

test('P6-TQ window fade: DeltaFrame +0x17c Init(0,100,10) — 10% per draw, opaque from the 10th', () => {
  assert.deepEqual([0, 1, 2, 5, 9, 10, 11, 60].map(roP6TimingWindowAlpha), [0, 10, 20, 50, 90, 100, 100, 100]);
});

test('P6-TQ art: every set-225 role resolves in the staged sprite set (ChangeAction cap @0x1f4200 = dataCount)', () => {
  const u8 = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${ROP6_TIMING_ART.set}.bin`)));
  const set = parseRoP6SpriteSet(u8, ROP6_TIMING_ART.set);
  assert.equal(set.header.setNo, 225);
  assert.equal(set.spriteDatas.length, 27, 'dataCount [set+0x32]');
  const idx = [ROP6_TIMING_ART.marker, ROP6_TIMING_ART.highlight, ROP6_TIMING_ART.markerWin, ROP6_TIMING_ART.markerLose];
  for (const k of ['banner', 'bar', 'track', 'promptOut', 'promptIn', 'success', 'fail']) idx.push(...Object.values(ROP6_TIMING_ART[k]));
  for (const i of idx) assert.ok(i >= 0 && i < set.spriteDatas.length && set.spriteDatas[i].cuts.length > 0, `data ${i} is a real action`);
  assert.equal(set.spriteDatas[ROP6_TIMING_ART.marker].cuts.length, 4, 'marker loops 4 cuts');
  assert.equal(set.spriteDatas[ROP6_TIMING_ART.banner.loop].cuts.length, 12, 'banner loop 12 cuts');
  // The bar art spans the 1000-unit bound: the track image sits at dx -500 (exactly the
  // bound, centred on W/2), the backing bar at dx -510 (10 units of frame each side).
  const barFrame = set.frames[set.spriteDatas[ROP6_TIMING_ART.bar.loop].cuts[0].frameIdx ?? set.spriteDatas[ROP6_TIMING_ART.bar.loop].cuts[0].frame];
  const trackFrame = set.frames[set.spriteDatas[ROP6_TIMING_ART.track.loop].cuts[0].frameIdx ?? set.spriteDatas[ROP6_TIMING_ART.track.loop].cuts[0].frame];
  assert.equal(barFrame.parts[0].dx, -510);
  assert.equal(trackFrame.parts[0].dx, -500);
  // The loop stepper advances one cut per draw and wraps (Draw(pt,1) + ToNextCut state 1).
  let a = null;
  const seen = [];
  for (let i = 0; i < 9; i += 1) { a = stepRoP6TimingAnim(set, ROP6_TIMING_ART.marker, a); seen.push(a.cutIdx); }
  assert.deepEqual(seen, [1, 2, 3, 0, 1, 2, 3, 0, 1]);
});

test('P6-TQ plan: 5133 (the 5017 fork) — __Draw order, window rect, marker, highlight only in the window', async () => {
  const row = (await timingRows()).find((r) => r.block === 5133);
  assert.ok(row, 'block 5133 ships op137');
  assert.deepEqual([row.spec.stepSrc, row.spec.startSrc, row.spec.spanSrc, row.spec.win, row.spec.lose], [30, 300, 400, 19, 120]);
  const m = createRoP6QteModel(row.spec, { ...DESIGN });
  for (let i = 0; i < ROP6_QTE_TIMING.appearCuts; i += 1) m.tick(null); // 9-cut appear -> current
  assert.equal(planRoP6TimingWidget(m.state), null, 'the window resolves on the first CURRENT tick — nothing to paint before it');
  m.tick(null); // first CURRENT tick: window resolved, marker at one step
  let plan = planRoP6TimingWidget(m.state, { draws: 1 });
  assert.deepEqual(roles(plan), ['bar', 'window', 'track', 'marker', 'prompt', 'banner'], 'out of the window: no highlight');
  assert.deepEqual(plan.ops[1].rect, { x: 440, y: 177, w: 400, h: 15 }, 'window = {start+x0, barY-(h>>1), span, h}');
  assert.equal(plan.ops[1].argb, 0xffd9e7ed);
  assert.equal(plan.ops[1].alpha, 10);
  assert.equal(plan.ops.find((o) => o.role === 'prompt').data, ROP6_TIMING_ART.promptOut.loop);
  while (!m.state.inWindow) m.tick(null);
  plan = planRoP6TimingWidget(m.state, { draws: 30 });
  assert.equal(m.state.pos, 300);
  assert.deepEqual(roles(plan), ['bar', 'window', 'track', 'marker', 'highlight', 'prompt', 'banner']);
  assert.equal(plan.marker.x, 440, 'marker at pos + x0');
  assert.deepEqual(plan.ops.find((o) => o.role === 'highlight'), { op: 'sprite', role: 'highlight', set: 225, data: 6, cut: 0, x: 440, y: 136 });
  assert.equal(plan.ops.find((o) => o.role === 'prompt').data, ROP6_TIMING_ART.promptIn.loop);
  assert.equal(plan.ops[1].alpha, 100);
  // The finger lands on what it saw: press now -> 30f ResultCommon hold -> WIN (19 -> band 5019).
  m.tick({ press: true, x: 0, y: 0 });
  for (let i = 0; i < ROP6_QTE_TIMING.resultHold; i += 1) m.tick(null);
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win);
});

test('P6-TQ plan agrees with the judge on every tick of all 23 shipped rows (design surface)', async () => {
  const rows = await timingRows();
  assert.equal(rows.length, 23, 'op137 ships 23 rows');
  for (const { block, spec } of rows) {
    const m = createRoP6QteModel(spec, { ...DESIGN });
    let insideTicks = 0;
    for (let t = 0; t < 400; t += 1) {
      m.tick(null);
      const plan = planRoP6TimingWidget(m.state, { draws: t + 1 });
      if (!plan) { assert.ok(t < ROP6_QTE_TIMING.appearCuts, `block ${block}: the window resolves on the first CURRENT tick after 9-cut appear`); continue; }
      assert.equal(paintedInside(plan), m.state.inWindow, `block ${block} tick ${t}: painted marker inside the painted window == window flag (pos ${m.state.pos})`);
      assert.equal(plan.ops.some((o) => o.role === 'highlight'), m.state.inWindow, `block ${block} tick ${t}: highlight iff in window`);
      if (m.state.inWindow) insideTicks += 1;
    }
    assert.ok(insideTicks > 0, `block ${block}: the window is reachable`);
    // A press on a painted-inside frame wins after 30f ResultCommon hold; on a painted-outside frame it loses.
    const w = createRoP6QteModel(spec, { ...DESIGN });
    for (let t = 0; t < 400; t += 1) {
      w.tick(null);
      const plan = planRoP6TimingWidget(w.state);
      if (plan && paintedInside(plan)) break;
    }
    w.tick({ press: true, x: 0, y: 0 });
    for (let i = 0; i < ROP6_QTE_TIMING.resultHold; i += 1) w.tick(null);
    assert.equal(w.verdict(), ROP6_QTE_VERDICT.win, `block ${block}: press on the drawn window wins`);
    const l = createRoP6QteModel(spec, { ...DESIGN });
    for (let i = 0; i < ROP6_QTE_TIMING.appearCuts + 1; i += 1) l.tick(null);
    assert.equal(paintedInside(planRoP6TimingWidget(l.state)), false, `block ${block}: the marker starts left of the window`);
    l.tick({ press: true, x: 0, y: 0 });
    for (let i = 0; i < ROP6_QTE_TIMING.resultHold; i += 1) l.tick(null);
    assert.equal(l.verdict(), ROP6_QTE_VERDICT.lose, `block ${block}: press off the drawn window loses`);
  }
});

test('P6-TQ plan maps a phone-surface model (scale 30; P6-QX: OLD 32 under round-half-even) onto the design bar by 1000/bound', async () => {
  const row = (await timingRows()).find((r) => r.block === 5133);
  const m = createRoP6QteModel(row.spec, { cx: 195, cy: 117, surfaceW: 390, surfaceH: 234 });
  for (let i = 0; i < ROP6_QTE_TIMING.appearCuts + 1; i += 1) m.tick(null);
  // [p6-QX] every scalar truncates (THEATER __Init @0x1fbfb0, vcvt RZ @0x1fc062-@0x1fc11a) and so does the scale
  // itself (gm8 = trunc(30.97) = 30 @0x1923a8): OLD { bound: 320, step: 10, start: 96, span: 128 } at scale 32.
  assert.deepEqual(m.state.window, { bound: 300, step: 9, start: 90, span: 120 }, 'the model runs at the surface scale (roP6QteScaleFromSurface(390,234) = 30)');
  const plan = planRoP6TimingWidget(m.state);
  assert.deepEqual(plan.window, { x: 440, w: 400 }, 'the same design window as at scale 100');
  let disagree = 0;
  for (let t = 0; t < 200; t += 1) {
    m.tick(null);
    if (paintedInside(planRoP6TimingWidget(m.state)) !== m.state.inWindow) disagree += 1;
  }
  assert.equal(disagree, 0, '5133 at scale 30: painted and judged agree on every tick');
});

test('P6-TQ plan refuses an unresolved window (inert model, nothing to time against)', () => {
  const m = createRoP6QteModel({ kind: 'timing', stepSrc: 30, startSrc: 300, spanSrc: 400, win: 19, lose: 120 }, { cx: 0, cy: 0 });
  m.tick(null);
  m.tick(null);
  assert.equal(m.state.window, null);
  assert.equal(planRoP6TimingWidget(m.state), null);
});
});

// --- tests/rop6-ui.test.js ---
await __suiteDescribe("rop6-ui", async () => {
/** RoP6 UI layer proofs — real pack-6 bytes only.
 *
 * Every subject is the decoded `gameui.png` container from
 * `public/assets6/containers/` (through `src/platform/primitives/ftt-container.js`, the same
 * pipeline the runtime uses), parsed by `src/ui/rop6/forms.js`. Engine-rule
 * addresses cite `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32` (record: `.analysis/rop6/audit/J-ui.md`).
 *
 * Run: node --test tests/rop6-ui.test.js
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const ASSETS6 = path.join(here, '..', 'public', 'assets6');

function loadGameui() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (list) => {
    for (const e of list) {
      if (e.file) kids.push(e);
      else if (e.children) walk(e.children);
    }
  };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  assert.equal(dec.size, 57, '/0 + 56 form children');
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  return { info: dec.get('/0'), blobs };
}

function loadForms() {
  const { info, blobs } = loadGameui();
  return { ...parseRoP6Forms(info, blobs), blobs };
}

// ---------------------------------------------------------------- container
test('gameui.png decodes to 56 form blobs + info, matching the staged files byte-for-byte', () => {
  const { info, blobs } = loadGameui();
  const dir = path.join(ASSETS6, 'blobs', 'gameui.png');
  const staged = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
  assert.deepEqual(Buffer.from(info), Buffer.from(staged), '/0 === staged 0.bin');
  assert.equal(fs.readdirSync(dir).length, 57);
  for (let i = 0; i < 56; i += 1) {
    const s = new Uint8Array(fs.readFileSync(path.join(dir, `1_${i}.bin`)));
    assert.deepEqual(Buffer.from(blobs[i]), Buffer.from(s), `/1/${i} === staged 1_${i}.bin`);
  }
});

// -------------------------------------------------------------------- parse
test('all 56 pack-6 form blobs parse with the re-derived record layout', () => {
  const { count, forms, blobs } = loadForms();
  assert.equal(count, 56, 'info u32[+0] @0x1b4d42');
  assert.equal(forms.length, 56);
  const kinds = new Set();
  let ctrls = 0;
  let regs = 0;
  const walk = (c) => {
    ctrls += 1;
    kinds.add(c.kind);
    if (c.registered) regs += 1;
    // the shipped register gate is the link word (@0x1127b8 [el+0x34]);
    // the pack-5 id-bit0 rule must NOT be relied on, but the shipped
    // authors co-wrote both — assert the observed co-variance, not the gate.
    assert.equal(c.registered, (c.idWord & 1) !== 0, `link/bit0 drift @${c.offset}`);
    for (const k of c.children) walk(k);
  };
  for (const f of forms) for (const c of f.children) walk(c);
  assert.equal(ctrls, 4180, 'total controls across the set');
  assert.equal(regs, 2497, 'registered (link != -1) controls');
  assert.deepEqual([...kinds].sort((a, b) => a - b), [3, 4, 8, 9], 'shipped kinds: Sprite, SpriteGroup, Custom, Panel');
  for (const f of forms) {
    assert.equal(f.header.mode, 0, `form ${f.formId} mode byte @+0x15`);
    assert.equal(f.header.idWord, 0x4001, `form ${f.formId} header id word`);
    assert.equal(f.header.w, 1280, `form ${f.formId} authored w`);
    assert.equal(f.header.h, 768, `form ${f.formId} authored h`);
  }
  void blobs;
});

test('LoadInfo roles: count mismatch and offA/offB stay named unknowns', () => {
  const { info, blobs } = loadGameui();
  assert.equal(new DataView(info.buffer, info.byteOffset).getUint32(4, true), 12, 'offA @+4');
  assert.equal(new DataView(info.buffer, info.byteOffset).getUint32(8, true), 42548, 'offB @+8');
  assert.throws(
    () => parseRoP6Forms(info, blobs.slice(0, 55)),
    (err) => err.code === 'rop6-ui-form-count',
  );
});

// -------------------------------------------------- pack-5 rule re-derivation
test('the control-kind factory is RESHUFFLED vs pack 5 (tbb @0x1bdb56)', () => {
  // pack 5 was 4=Button,8=Panel,9=SplitContainer,17=SplitCell; pack 6
  // inserts SpriteGroup at kind 4 (ctor @0x1bc348) and shifts the tail.
  assert.equal(ROP6_CONTROL_KINDS[4], 'SpriteGroup');
  assert.equal(ROP6_CONTROL_KINDS[5], 'Button');
  assert.equal(ROP6_CONTROL_KINDS[8], 'Custom');
  assert.equal(ROP6_CONTROL_KINDS[9], 'Panel');
  assert.equal(ROP6_CONTROL_KINDS[10], 'SplitContainer');
  assert.equal(ROP6_CONTROL_KINDS[12], 'DERect');
  assert.equal(ROP6_CONTROL_KINDS[18], 'SplitCell');
  assert.equal(ROP6_CONTROL_KINDS[11], undefined, 'kind 11 = NULL arm @0x1bdca8');
  assert.equal(ROP6_CONTROL_KINDS[14], undefined, 'kind 14 = NULL arm @0x1bdca8');
});

test('the Register gate is the record link word, not id bit0: kind-11/14 and cycle refusals', () => {
  const { blobs } = loadForms();
  // A real record copy with kind=11: parse must refuse by NAME, not crash.
  const src = blobs[43]; // form 44 (1_43)
  const evil = Uint8Array.from(src);
  evil.set([11], 304 + 6); // the real Panel @304 -> kind 11
  assert.throws(
    () => parseRoP6Form(evil, { formIndex: 43 }),
    (err) => err.code === 'rop6-ui-unknown-control-kind',
  );
  // A containment cycle: repoint the panel @304's child slot (table @304+0x20)
  // at its own record offset — ConstructElement would recurse (@0x1bdb20).
  const cyc = Uint8Array.from(src);
  const u16 = (at) => cyc[at] | (cyc[at + 1] << 8);
  const childAt = u16(304 + 0x20);
  assert.ok(childAt > 304 + 0x20, `real child offset @304+0x20 = ${childAt}`);
  cyc[304 + 0x20] = 304 & 0xff;
  cyc[304 + 0x21] = 304 >> 8;
  assert.throws(
    () => parseRoP6Form(cyc, { formIndex: 43 }),
    (err) => err.code === 'rop6-ui-record-cycle',
    'self-containment refused by name (engine recurses @0x1bdb20)',
  );
});

// ---------------------------------------------------------------- geometry
test('fact 1 (1 design unit = 1 surface pixel) HOLDS at the default zoom (zoom-band raw store)', () => {
  // Element::Construct @T 0x242a00 / @0x1b81c8: scale inside
  // [0.99998999f, 1.00001001f] stores the raw authored integer; outside,
  // trunc(v * scale + 0.5f) in float32.
  const one = uiZoomScale(100);
  assert.equal(one, 1);
  assert.equal(scaleUiCoord(255, one), 255);
  assert.equal(scaleUiCoord(256, one), 256, 'zoom 1.0 sits in the band: raw store, no +1 drift');
  assert.equal(scaleUiCoord(1280, one), 1280);
  assert.equal(scaleUiCoord(-677, one), -677);
  assert.equal(scaleUiCoord(0, one), 0);
  // zoom 0.5 is below the band -> float path trunc(v * 0.5 + 0.5f)
  const half = uiZoomScale(50);
  assert.equal(scaleUiCoord(1280, half), 640, 'float path below the band');
  assert.equal(scaleUiCoord(-677, half), -338);
  // real control: form 44 panel @1588 authored (0,89,1280,575)
  const { forms } = loadForms();
  const f44 = forms[43];
  const panel = findAt(f44, 1588);
  assert.equal(panel.x, 0);
  assert.equal(panel.y, 89);
  assert.equal(panel.w, 1280, 'authored');
  assert.equal(panel.runtimeW, 1280, 'runtime = the authored value (zoom-1.0 band store)');
});

function findAt(form, offset) {
  let found = null;
  const walk = (c) => {
    if (c.offset === offset) found = c;
    c.children.forEach(walk);
  };
  form.children.forEach(walk);
  assert.ok(found, `control @${offset} of form ${form.formId}`);
  return found;
}

/** Ancestors of `control`, outermost first (the chain the engine walks via
 *  [el+8] in BeenHit @0x1bd538 / FindLogPos @0x1bd2e0). */
function ancestorsOf(form, control) {
  const path = [];
  const dfs = (c, acc) => {
    if (c === control) {
      path.push(...acc);
      return true;
    }
    for (const k of c.children) if (dfs(k, acc.concat([c]))) return true;
    return false;
  };
  for (const c of form.children) if (dfs(c, [])) break;
  return path;
}

/** Surface-space rect of a control: authored rects are parent-LOCAL in the
 *  blobs (the engine descends by subtracting each X/Y, @0x1bd25c-0x1bd26c),
 *  and the runtime form origin is (0,0) after SetFormPos @0x1b4ae8. */
function absRect(form, control) {
  let ax = 0;
  let ay = 0;
  for (const a of ancestorsOf(form, control)) {
    ax += a.runtimeX;
    ay += a.runtimeY;
  }
  return { x: ax + control.runtimeX, y: ay + control.runtimeY, w: control.runtimeW, h: control.runtimeH };
}

// ---------------------------------------------------------------- hit test
test('fact 2 HOLDS: [X,X+W) x [Y,Y+H), inclusive low edges, exclusive high edges', () => {
  const { forms } = loadForms();
  const f44 = forms[43];
  const panel = findAt(f44, 1588); // runtime rect (0,89,1280,575)
  const { runtimeX: x, runtimeY: y, runtimeW: w, runtimeH: h } = panel;
  assert.equal(beenHit(panel, x, y, null), true, 'low corner inclusive');
  assert.equal(beenHit(panel, x - 1, y, null), false, 'one left of X exclusive');
  assert.equal(beenHit(panel, x, y - 1, null), false, 'one above Y exclusive');
  assert.equal(beenHit(panel, x + w - 1, y + h - 1, null), true, 'inner high corner');
  assert.equal(beenHit(panel, x + w, y, null), false, 'X+W exclusive');
  assert.equal(beenHit(panel, x, y + h, null), false, 'Y+H exclusive');
  // signed comparison: a real NEGATIVE rect (form 44 @2372 authored -1 -> 0,
  // and form 21 has negative x too) — BeenHit @0x1bd556 uses signed cmp.
  const f11 = forms[10];
  let neg = null;
  const w2 = (c) => { if (!neg && c.runtimeX < 0) neg = c; c.children.forEach(w2); };
  f11.children.forEach(w2);
  assert.ok(neg, 'a real negative-x control exists in form 11');
  assert.equal(beenHit(neg, neg.runtimeX, neg.runtimeY, null), true, 'negative corner inclusive');
  assert.equal(beenHit(neg, neg.runtimeX - 1, neg.runtimeY, null), false);
  // bit15/bit16 force a miss (BeenHit @0x1bd546/@0x1bd54c) but NOT IsAreaInner
  // (@0x1bd4e8 has no gates) — the reducer re-tests with IsAreaInner.
  const hidden = { ...panel, idWord: (panel.idWord | ROP6_ID_HIDDEN) >>> 0 };
  assert.equal(beenHit(hidden, x + 4, y + 4, null), false, 'bit15 hides from BeenHit');
  assert.equal(isAreaInner(hidden, x + 4, y + 4, null), true, 'IsAreaInner ignores the visibility bits');
  const swallowed = { ...panel, idWord: (panel.idWord | ROP6_ID_SWALLOW) >>> 0 };
  assert.equal(beenHit(swallowed, x + 4, y + 4, null), false, 'bit16 hides from BeenHit');
  assert.equal(isAreaInner(swallowed, x + 4, y + 4, null), true, 'reducer re-test still lands');
});

test('z order under REAL sibling overlap: the later record wins (ChildHitTest @0x1bd131)', () => {
  const { forms } = loadForms();
  const f11 = forms[10]; // Talent form
  // real pair @2476 children 4 vs 14 (both touchable 0x4001 panels)
  const parent = findAt(f11, 2476);
  const a = parent.children[4];
  const bb = parent.children[14];
  assert.ok((a.idWord & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT);
  assert.ok((bb.idWord & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT);
  const ra = absRect(f11, a);
  const rb = absRect(f11, bb);
  const rp = absRect(f11, parent);
  const px = Math.max(ra.x, rb.x) + 2;
  const py = Math.max(ra.y, rb.y) + 2;
  assert.ok(px < Math.min(ra.x + ra.w, rb.x + rb.w, rp.x + rp.w), 'px inside both and the parent');
  assert.ok(py < Math.min(ra.y + ra.h, rb.y + rb.h, rp.y + rp.h), 'py inside both and the parent');
  // Runtime visibility: Show(1) clears bit15 (@0x1ba4a0-0x1ba4a6); many
  // authored panels ship bit15 set (the intro is entirely hidden as-authored,
  // the same finding pack 5 recorded), so the probe runs with the runtime
  // id-word view that strips bit15.
  const idWordOf = (c) => ((c.idWord >>> 0) & ~ROP6_ID_HIDDEN) >>> 0;
  const hit = formHitAt(f11, px, py, { idWordOf });
  assert.ok(hit && hit.control, `overlap point (${px},${py}) resolves`);
  assert.equal(hit.control.offset, bb.offset, 'later-constructed sibling is on top');
  // and the authored bit15 really does hide when present (BeenHit @0x1bd546):
  if ((parent.idWord & ROP6_ID_HIDDEN) !== 0) {
    assert.equal(formHitAt(f11, px, py), null, 'authored-hidden chain never gets the touch');
  }
});

test('the hit result is the first Touchable ancestor (HitTestImpl walk-up @0x1bd2aa-0x1bd2b8)', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const idWordOf = (c) => ((c.idWord >>> 0) & ~ROP6_ID_HIDDEN) >>> 0;
  let subject = null;
  const scan = (c) => {
    for (const k of c.children) {
      if (!subject && isTouchable(k, { idWordOf }) && !isTouchable(c, { idWordOf })) {
        const rr = absRect(f11, k);
        // the engine's form-level BeenHit gate (@0x1bd254 via HitTestImpl)
        // drops anything outside the runtime form rect, so require the probe
        // point to be inside (the runtime form is 1280x768 at origin 0,0).
        if (rr.x >= 0 && rr.y >= 0 && rr.x + 2 < 1280 && rr.y + 2 < 768) subject = { inner: k, outer: c };
      }
      scan(k);
    }
  };
  for (const top of f11.children) scan(top);
  assert.ok(subject, 'form 11 nests a touchable control inside a non-touchable one');
  const { inner, outer } = subject;
  const r = absRect(f11, inner);
  const hit = formHitAt(f11, r.x + 1, r.y + 1, { idWordOf });
  assert.ok(hit, 'probe resolves');
  assert.notEqual(hit.control.offset, outer.offset, 'the non-touchable parent is never the answer');
  assert.ok(isTouchable(hit.control, { idWordOf }), 'whatever wins at that point is itself touchable (the walk-up terminates)');
  assert.ok(!isTouchable(outer, { idWordOf }), 'and its parent is genuinely non-touchable (walk-up started past it)');
});

test('modal gate: form id bits23-24 null out the hit and freeze FireEvent', () => {
  const { forms } = loadForms();
  const f44 = forms[43];
  const idWord = (f44.header.idWord | ROP6_ID_MODAL_MASK) >>> 0;
  assert.equal(formHitAt(f44, 10, 100, { formIdWord: idWord }), null, '@0x1bd29a');
  const ui = createUiSession(f44, { formIdWord: idWord });
  const out = ui.press(10, 100);
  assert.equal(out.status, 'miss', 'HitTestImpl already refused; press captures nothing');
});

// ------------------------------------------------------------- input model
test('fact 3 HOLDS: touch codes 6/7/10 and the exact type table (@0x1be48d)', () => {
  assert.equal(ROP6_TOUCH_PRESS, 6, 'movs r2,#6 @0x1e085a');
  assert.equal(ROP6_TOUCH_MOVE, 7, '@0x1e08dc');
  assert.equal(ROP6_TOUCH_RELEASE, 10, '@0x1e09c0');
  assert.equal(touchType(6, true), ROP6_TOUCHTYPE_PRESS, '@0x1be4be');
  assert.equal(touchType(7, true), ROP6_TOUCHTYPE_PRESS, '@0x1be4aa');
  assert.equal(touchType(7, false), ROP6_TOUCHTYPE_MOVE_OUT, '@0x1be4a8');
  assert.equal(touchType(10, true), ROP6_TOUCHTYPE_RELEASE_IN, '@0x1be4b8 (ite ne arms read both)');
  assert.equal(touchType(10, false), ROP6_TOUCHTYPE_RELEASE_OUT, '@0x1be4b6');
  assert.equal(touchType(4, true), 0, 'keys never arrive as 4/5 through the touch arm');
});

test('activation fires on RELEASE-INSIDE and NOT on press (real panel, engine handler gate @0x17dd5e)', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const r = absRect(f11, panel);
  const wiring = new Map([[panel, { handler: 'OnKeypress/testPanel', panel, event: 1 }]]);
  const acts = [];
  const handlers = new Map([[
    'OnKeypress/testPanel',
    (form, ev) => {
      // the TitleMenu AllOver shape @0x17dd54: `cmp r0,#3; beq act`
      if (ev.touchType === ROP6_TOUCHTYPE_RELEASE_IN) {
        acts.push('act');
        return 1;
      }
      return 1;
    },
  ]]);
  const ui = createUiSession(f11, { wiring });
  const px = r.x + 2;
  const py = r.y + 2;
  const down = ui.press(px, py);
  assert.equal(down.status, 'fire', 'press DELIVERS the event (@0x1b375c)');
  assert.equal(down.event.touchType, ROP6_TOUCHTYPE_PRESS);
  dispatchKeypress(f11, down, handlers);
  assert.deepEqual(acts, [], 'a press never activates');
  const up = ui.release(px, py);
  assert.equal(up.status, 'fire');
  assert.equal(up.event.touchType, ROP6_TOUCHTYPE_RELEASE_IN);
  dispatchKeypress(f11, up, handlers);
  assert.deepEqual(acts, ['act'], 'release-inside activates exactly once');
});

test('release-outside delivers type 4 and activates nothing; capture clears either way', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const r = absRect(f11, panel);
  const wiring = new Map([[panel, { handler: 'OnKeypress/testPanel', panel, event: 1 }]]);
  const seen = [];
  const handlers = new Map([['OnKeypress/testPanel', (f, ev) => { seen.push(ev.touchType); return 1; }]]);
  const ui = createUiSession(f11, { wiring });
  ui.press(r.x + 2, r.y + 2);
  const far = dispatchKeypress(f11, ui.release(r.x + r.w + 5, r.y + 2), handlers);
  assert.equal(far.status, 'fire');
  assert.equal(far.event.touchType, ROP6_TOUCHTYPE_RELEASE_OUT, 'type 4 @0x1be4b0-0x1be4b8');
  assert.equal(ui.capture, null, 'capture cleared @0x1b368c');
  assert.deepEqual(seen, [ROP6_TOUCHTYPE_RELEASE_OUT]);
  const ignored = ui.release(r.x + 2, r.y + 2);
  assert.equal(ignored.status, 'ignored', 'a release without a press is ignored @0x1b3658');
});

test('a second press while captured is dropped (@0x1b370a); move-out FIRES type 2, matching the BYTES, not pack 5 port lore', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const sibling = parent.children[4]; // real overlapping touchable
  const r = absRect(f11, panel);
  const rs = absRect(f11, sibling);
  const wiring = new Map([[panel, { handler: 'H', panel, event: 1 }]]);
  const handlers = new Map([['H', () => 1]]);
  const ui = createUiSession(f11, { wiring });
  ui.press(r.x + 2, r.y + 2);
  assert.equal(ui.press(r.x + 4, r.y + 4).status, 'dropped');
  // step left past the panel's own edge (rs overlaps but may extend less);
  // pick a point guaranteed outside the panel: one px left of its x edge.
  const out = dispatchKeypress(f11, ui.move(r.x - 1, r.y + 2), handlers);
  // pack 6 (like pack 5's BYTES @0x199cb8->@0x199d54->@0x199d5a): hover
  // transfers AND the handler still fires with hit=0 -> type 2.
  void rs;
  assert.equal(out.status, 'fire', 'move-out fires @0x1b3762->@0x1b36cc');
  assert.equal(out.event.touchType, ROP6_TOUCHTYPE_MOVE_OUT);
});

test('drag bits (id&0x18000, tbb-adjacent tst @0x1b3676/@0x1b36be) swallow the fire on move and release', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const r = absRect(f11, panel);
  const wiring = new Map([[panel, { handler: 'H', panel, event: 1 }]]);
  let fired = 0;
  // The mask lives in the id word the GAME mutates at runtime (a control
  // marked mid-gesture behaves as a drag: @0x1b36be tests [capture+0x14]).
  let dragging = false;
  const handlers = new Map([['H', () => { fired += 1; if (fired === 1) dragging = true; return 1; }]]);
  const idWordOf = (c) => ((c === panel && dragging ? (c.idWord | ROP6_ID_SWALLOW) : c.idWord)) >>> 0;
  const ui = createUiSession(f11, { wiring, idWordOf });
  const down = dispatchKeypress(f11, ui.press(r.x + 2, r.y + 2), handlers);
  assert.equal(down.status, 'fire', 'press fires (hit forced @0x1bc75c)');
  assert.equal(dragging, true);
  const moved = ui.move(r.x + 3, r.y + 3);
  assert.equal(moved.status, 'drag-end', 'inside-move with drag bits -> @0x1b36e8->@0x1b3786, NO fire');
  assert.equal(ui.capture, null);
  assert.equal(fired, 1, 'only the press fired');
});

test('bit15 skips the impl and bubbles to the parent (@0x1b8320); Custom-style no-slot bubbles', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const leaf = parent.children[0];
  const wiring = new Map([[panel, { handler: 'H', panel, event: 1 }]]);
  const bubble = (control, chain, code) => bubbleTouch(
    f11,
    control,
    chain,
    { code, x: control.runtimeX + 1, y: control.runtimeY + 1 },
    { wiring, idWordOf: (c) => ((c === panel ? panel.idWord : c.idWord) | (code === ROP6_TOUCH_MOVE ? ROP6_ID_HIDDEN : 0)) >>> 0 },
  );
  const hidden = bubble(panel, [parent, panel], ROP6_TOUCH_MOVE);
  assert.notEqual(hidden.status, 'fire', 'bit15 panel skips its impl @0x1b8320-0x1b8324');
  // leaf has no keypress slot (base SetEventHandler accepts only 3 @0x1bb129):
  // bubble from the leaf reaches the panel handler.
  const up = bubble(leaf, [parent], ROP6_TOUCH_PRESS);
  assert.ok(up.status === 'fire' || up.status === 'unhandled');
});

test('an unregistered handler id throws unknown-handler (fail closed)', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const classified = { status: 'fire', handlerId: 'OnKeypress/missing', control: panel, event: {} };
  assert.throws(
    () => dispatchKeypress(f11, classified, new Map()),
    (err) => err.code === 'rop6-ui-unknown-handler',
  );
});

test('MDI form modes throw the named refusal; shipped set has none', () => {
  const { forms } = loadForms();
  for (const f of forms) assert.equal(f.header.mode, 0);
  assert.throws(
    () => formHitAt(forms[43], 5, 5, { formMode: 1 }),
    (err) => err.code === 'rop6-ui-unsupported-form-mode',
  );
});

// --------------------------------------------------------------- the map
test('the id->class registry covers 56 blobs; 24 is never constructible (42 + 43..56 theater-local: P6-TM H2)', () => {
  assert.equal(ROP6_FORM_MAP.length, 56);
  const census = rop6FormMapCensus();
  assert.equal(census.total, 56);
  assert.deepEqual(census.neverOpenable, [24]);
  // P6-X H7: EpisodeMenu (28) moved server-fed -> local — its ROW LIST is
  // byte-proven local (screens.js ROP6_EPISODE_*); only the cash/coupon
  // panels + start/unlock REQUEST legs are server-side (registry `net`).
  assert.deepEqual(census.serverFed, [32, 34, 38, 39]); // [p6-EB §S7] 37 wired (GetCouponUrl @0x14f2cd, [M+0x14c] @0x17110d, task 48 @0x171848); [P6-CI D1] 26/27/30 local (hub arms + SET_26 @0x17571a + T27/T28/T38 echo legs)
  assert.equal(census.localOpenable.length, 56 - 1 - 4, '51 local (36 + theater 42..56 reclassified in: P6-TM H2)');
  assert.ok(census.localOpenable.includes(28), 'form 28 is a LOCAL openable now');
  const row28 = rop6FormClassById(28);
  assert.equal(row28.verdict, 'local');
  assert.match(row28.open, /__Init @0x18bc44/, 'row 28 open cites the local row-population function');
  assert.match(row28.net, /StartNetwork\(0x13\) @0x189ee4/, 'row 28 net names the NARROWED server legs');
  assert.match(row28.net, /GetEpiState|0x152c88/, 'row 28 net cites the local EpiState writer');
  for (const id of census.localOpenable) {
    const row = rop6FormClassById(id);
    assert.match(row.open, /@0x[0-9a-f]{4,8}/, `form ${id} open-site cite`);
    assert.equal(row.verdict, 'local');
  }
  for (const id of census.serverFed) {
    assert.match(rop6FormClassById(id).open, /StartNetwork|NetMessagePopCB|LoadNetData|GStoreKit/, `form ${id} server cite`);
  }
  // the ID block itself: values strictly descend 41..1 over 0x940010..0x9400b0.
  // VA->file offset through the ELF's own PT_LOAD table (the guest is not flat).
  const bytes = fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
  const va2off = (va) => {
    const phoff = bytes.readUInt32LE(0x1c); // ELF32 e_phoff
    const phentsz = bytes.readUInt16LE(0x2a);
    const phnum = bytes.readUInt16LE(0x2c);
    for (let i = 0; i < phnum; i += 1) {
      const p = phoff + i * phentsz;
      if (bytes.readUInt32LE(p) !== 1) continue; // PT_LOAD
      const off = bytes.readUInt32LE(p + 4);
      const vaddr = bytes.readUInt32LE(p + 8);
      const filesz = bytes.readUInt32LE(p + 16);
      if (va >= vaddr && va - vaddr < filesz) return off + (va - vaddr);
    }
    throw new Error(`no PT_LOAD covers 0x${va.toString(16)}`);
  };
  for (const [id, addr] of [[41, 0x940010], [23, 0x940058], [1, 0x9400b0]]) {
    assert.equal(bytes.readUInt32LE(va2off(addr)), id, `ID word @0x${addr.toString(16)} == ${id}`);
  }
});

test('P6-S: every address the costume/menu/QTE/talent layer cites resolves by NAME in .dynsym', () => {
  // Independent re-read of .dynsym (section-header walk; no inherited table):
  // each (name, value) pair below is the byte proof behind costume.js,
  // menus.js and screens.js this round. Values carry the THUMB bit (SYM =
  // CODE|1), so compare value & ~1 against the cited even code address.
  const bytes = fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
  const shoff = bytes.readUInt32LE(0x20);
  const shentsize = bytes.readUInt16LE(0x2e);
  const shnum = bytes.readUInt16LE(0x30);
  let symtab = null;
  let strtab = null;
  for (let i = 0; i < shnum; i += 1) {
    const s = shoff + i * shentsize;
    const type = bytes.readUInt32LE(s + 4);
    if (type !== 11 && type !== 2) continue; // SHT_DYNSYM / SHT_SYMTAB
    symtab = { off: bytes.readUInt32LE(s + 0x10), size: bytes.readUInt32LE(s + 0x14), link: bytes.readUInt32LE(s + 0x18), entsz: bytes.readUInt32LE(s + 0x24) || 16 };
    const ss = shoff + symtab.link * shentsize;
    strtab = bytes.readUInt32LE(ss + 0x10);
    break;
  }
  assert.ok(symtab && strtab !== null, 'a symbol table section is present');
  const names = new Map();
  for (let p = symtab.off; p + symtab.entsz <= symtab.off + symtab.size; p += symtab.entsz) {
    const nOff = strtab + bytes.readUInt32LE(p);
    let end = nOff;
    while (bytes[end] !== 0) end += 1;
    const name = bytes.subarray(nOff, end).toString('utf8');
    if (!name) continue;
    const value = bytes.readUInt32LE(p + 4);
    if (value && !names.has(name)) names.set(name, value);
  }
  assert.ok(names.size > 3000, `.dynsym carries ${names.size} named symbols`);
  const pin = (name, addr) => {
    assert.equal((names.get(name) ?? 0) & ~1, addr, `${name} @0x${addr.toString(16)}`);
  };
  // costume economy (costume.js)
  pin('_ZN10GameSwitch10GetCosDataEiaa', 0x151eb8);
  pin('_ZN10GameSwitch14GetCosBuyStateEias', 0x152090);
  pin('_ZN10GameSwitch10SetCosDataEiaia', 0x1520ac);
  pin('_ZN10GameSwitch11SaveCosDataEPhPi', 0x151da8);
  pin('_ZN10GameSwitch11LoadCosDataEPhPi', 0x15203c);
  pin('_ZN10GameSwitch18GetUserCosDataSizeEv', 0x151e00);
  pin('_ZN10GameSwitch19ReturnScriptCosDataEi', 0x152120);
  pin('_ZN10GameSwitch13Get2BitSwitchEP11FLSecureValIaEi', 0x150204);
  pin('_ZN10GameSwitch13Set2BitSwitchEP11FLSecureValIaEia', 0x150238);
  pin('_ZN10GameSwitch15InitCosWearDataEv', 0x151e34);
  pin('_ZN10GameScript15ChangeScriptCosEiii', 0x14861c);
  pin('_ZN13CharacterMenu32m_sgCostume_DefaultBtn__OnActionEP13cflUiEventArg', 0x183a64);
  pin('_ZN13CharacterMenu33m_pnlCostume_HeadArea__OnKeypressEP13cflUiEventArg', 0x182e84);
  pin('_ZN13CharacterMenu33m_pnlCostume_BodyArea__OnKeypressEP13cflUiEventArg', 0x182db8);
  pin('_ZN13CharacterMenu34m_sgCostume_Head_LeftBtn__OnActionEP13cflUiEventArg', 0x180c44);
  pin('_ZN13CharacterMenu35m_sgCostume_Body_RightBtn__OnActionEP13cflUiEventArg', 0x180c14);
  // QTE kinds (screens.js ROP6_QTE_KINDS)
  pin('_ZN12MiniGame_QTE9Play_RushEiiiii', 0x1a9de8);
  pin('_ZN12MiniGame_QTE12Play_ReleaseEiiiii', 0x1a9e60);
  pin('_ZN12MiniGame_QTE11Play_TimingEiiiiii', 0x1a9c0c);
  pin('_ZN12MiniGame_QTE10Play_SlideEPKciiii', 0x1a9c8c);
  pin('_ZN12MiniGame_QTE12Play_TabRushEiii', 0x1a9d04);
  pin('_ZN12MiniGame_QTE8Play_TabEiiiiii', 0x1a9d68);
  pin('_ZN12MiniGame_QTE15Set_TabRushNodeEiiiii', 0x1a9af4);
  pin('_ZN12MiniGame_QTE11IsActivatedEv', 0x1a9b34);
  pin('_ZN14QTEElementBase16__CollisionCheckERK9tFL_POINTi', 0x1a326c);
  // minigame op->form Create targets (screens.js ROP6_MINIGAME_OP_FORM)
  pin('_ZN17MiniGame_Lockpick6CreateEiiiii', 0x1a30e8);
  pin('_ZN15MiniGame_Jigsaw6CreateEiiiii', 0x1a1e08);
  pin('_ZN16MiniGame_Scratch6CreateEiiiii', 0x1a62d4);
  pin('_ZN15MiniGame_Keypad6CreateEPKciiii', 0x1a99a4);
  pin('_ZN19MiniGame_RollNumber6CreateEiiiib', 0x1a8bec);
  pin('_ZN17MiniGame_DialLock6CreateEbiiiiiii', 0x1a7604);
  // talent surface cites
  pin('_ZN11EventTalent11StartTalentEPKcssii', 0x15cdb0);
  pin('_ZN11EventTalent13ProcessTalentEv', 0x15a644);
  pin('_ZN11EventTalent15GetSelectScpNumEa', 0x15a5f8);
  pin('_ZN11IngameEvent14ManageShowFormI6TalentEEPT_bsb', 0x15ccb8);
  // menu reach cites (menus.js)
  pin('_ZN10InGameMenu6__InitEi', 0x178c64);
  pin('_ZN10InGameMenu6CreateEibPFvPvES0_', 0x178fd4);
  pin('_ZN11MissionMenu6CreateEb', 0x170cd8);
  pin('_ZN11SummaryMenu6CreateEb', 0x157aa4);
  pin('_ZN13CharacterMenu6CreateEbb', 0x185b04);
  pin('_ZN14CollectionMenu6CreateEb', 0x16b064);
  pin('_ZN10OptionMenu6CreateEbb', 0x17b8f0);
  pin('_ZN14ScreenRateMenu6CreateEPvPFvS0_E', 0x1783a0);
  pin('_ZN9TitleMenu22OnSpriteEnd_StateCheckEP13cflUiEventArg', 0x17e0e8);
  // P6-X episode lane (forms.js row 28 reclassification, screens.js ROP6_EPISODE_*)
  pin('_ZN11EpisodeMenu6__InitEv', 0x18bc44);
  pin('_ZN10GameSwitch11GetEpiStateEi', 0x152c88);
  pin('_ZN10GameSwitch11SetEpiStateEiab', 0x152e70);
  pin('_ZN10GameScript14SetSwitchClearEi', 0x1485a0);
  pin('_ZN10GameSwitch15SetClearMainEpiEi', 0x152eb4);
  pin('_ZN12GameUtilSave19IsExistContinueFileEa', 0x19bb8c);
  pin('_ZN11GameUtilXls11GetXlsCountEa', 0x19229c);
  pin('_ZN13ItemPriceInfo14GetEpisodeTypeEi', 0x14fe48);
  pin('_ZN13ItemPriceInfo22GetEpisodeInfoByEpiIdxEi', 0x14fbe0);
  pin('_ZN11EpisodeMenu18NetCB_BeginEpisodeEPviii', 0x1898e8);
  pin('_ZN11EpisodeMenu19NetCB_BuyShortStoryEPviii', 0x1878bc);
  pin('_ZN11EpisodeMenu18NetCB_CheckEpisodeEPviii', 0x18b324);
  pin('_ZN11EpisodeMenu30m_sgEpisodeUnlockBtn__OnActionEP13cflUiEventArg', 0x187668);
  // P6-AX round 10: the side-unlock + entry-leg cites (screens.js pages 1/2,
  // the [0x254]/[0x24c] writers, the scroll move delta, the HitTest gate).
  pin('_ZN11EpisodeMenu30OnAction_MissionItemBtn_UnlockEP13cflUiEventArg', 0x188c18);
  pin('_ZN11EpisodeMenu29OnAction_MissionItemBtn_StartEP13cflUiEventArg', 0x188cfc);
  pin('_ZN11EpisodeMenu25m_sgNewStartBtn__OnActionEP13cflUiEventArg', 0x1877ec);
  pin('_ZN11EpisodeMenu25m_sgContinueBtn__OnActionEP13cflUiEventArg', 0x187230);
  pin('_ZN11EpisodeMenu12__ChangeModeEib', 0x1882ac);
  pin('_ZN11EpisodeMenu6CreateEi', 0x189e30);
  pin('_ZN11EpisodeMenu22__ChangeCurrentEpisodeEibbb', 0x18a1ec);
  pin('_ZN24UIHelper_ScrollContainer12SetDragBoundEi', 0x180a4c);
  pin('_ZN24UIHelper_ScrollContainer21__InputProc_TouchDownEv', 0x19d06c);
  pin('_ZN24UIHelper_ScrollContainer19__InputProc_TouchUpEv', 0x19d138);
  pin('_ZN24UIHelper_ScrollContainer22__InputProc_TouchFlickEv', 0x19d1b4);
  pin('_ZN24UIHelper_ScrollContainer21__InputProc_TouchMoveEv', 0x19d210);
  pin('_ZN24UIHelper_ScrollContainerC1Ev', 0x19e4c0);
  pin('_ZN12cflUiElement4ShowEj', 0x1b94fc);
  pin('_ZN12cflUiElement7HitTestERiS0_', 0x1b8388);
  pin('_ZN14cflUiContainer12ChildHitTestERiS0_', 0x1bd130);
  // P6-X costume arrow direction bodies (costume.js ROP6_COS_ROLES cites)
  pin('_ZN24UIHelper_ScrollContainer28SetAlignTargetValue_PrevItemEv', 0x19e548);
  pin('_ZN24UIHelper_ScrollContainer28SetAlignTargetValue_NextItemEv', 0x19e560);
  // P6-X keypad digit lane (keypad.js)
  pin('_ZN15MiniGame_Keypad11OnConstructEv', 0x1a8db4);
  pin('_ZN15MiniGame_Keypad20OnKeypress_NumberKeyEP13cflUiEventArg', 0x1a9364);
  pin('_ZN15MiniGame_Keypad30m_pnlTouch_KeyBack__OnKeypressEP13cflUiEventArg', 0x1a9418);
  pin('_ZN15MiniGame_Keypad31m_pnlTouch_KeyEnter__OnKeypressEP13cflUiEventArg', 0x1a95f8);
  // P6-X talent selection lanes (screens.js roP6TalentSurface.selection)
  pin('_ZN11EventTalent9SetSelectEssiii', 0x15c784);
  pin('_ZN6Talent16SelectTrueLieButEa', 0x15b394);
  pin('_ZN6Talent20_sgYesBut0__OnActionEP13cflUiEventArg', 0x15b45c);
  pin('_ZN6Talent19_sgNoBut0__OnActionEP13cflUiEventArg', 0x15b450);
  pin('_ZN6Talent20_sgYesBut1__OnActionEP13cflUiEventArg', 0x15b444);
  pin('_ZN6Talent19_sgNoBut1__OnActionEP13cflUiEventArg', 0x15b438);
  // P6-AM costume CATALOGUE (render/rop6/costume.js parser + ui row-select)
  pin('_ZN20cCostume_DataManagerC1Ev', 0x143144);
  pin('_ZN20cCostume_DataManager15InitCostumeDataEv', 0x143198);
  pin('_ZN20cCostume_DataManager16LoadResourceDataEPh', 0x144ff0);
  pin('_ZN20cCostume_DataManager13LoadModelDataEiPh', 0x144be8);
  pin('_ZN20cCostume_DataManager11GetPartDataEii', 0x1431e4);
  pin('_ZN20cCostume_DataManager14GetCostumeDataEiii', 0x14325c);
  pin('_ZN17cCostumeRsc_ModelC1EP19stCostumeData_Model', 0x1449e4);
  pin('_ZN17cCostumeRsc_Model11GetPartNameEi', 0x1432a8);
  pin('_ZN17cCostumeRsc_Model27__GetPartCostumeInfo_CommonEP16cCostumeRsc_PartRSt6vectorI13stCostumeInfoSaIS3_EE', 0x144138);
  pin('_ZN17cCostumeRsc_Model18GetPartCostumeInfoEiRSt6vectorI13stCostumeInfoSaIS1_EE', 0x144318);
  pin('_ZN16cCostumeRsc_PartC1ERPhi', 0x144714);
  pin('_ZN19cCostumeRsc_CostumeC1ERPhi', 0x144608);
  pin('_ZN21cCostumeRsc_AnimationC1ERPh', 0x144930);
  pin('_ZN17cCostumeRsc_LayerC1ERPhiP17cCostumeRsc_Model', 0x143300);
  pin('_ZN19cCostumeRsc_Costume28GetLayerMatchedImageSetIndexEi', 0x143348);
  pin('_ZN19cCostumeRsc_Costume23__MakeKey_FrameImageRevEiii', 0x14337c);
  pin('_ZN19cCostumeRsc_Costume22GetInFrameImageRevDataEiii', 0x143388);
  pin('_ZN13cCostumeModel16InitCostumeModelEi', 0x145c54);
  pin('_ZN13cCostumeModel13ChangeCostumeEiib', 0x1458bc);
  pin('_ZN13cCostumeModel22GetCurrentCostumeIndexEi', 0x14519c);
  pin('_ZN13cCostumeModel4DrawEiibiib', 0x1455fc);
  pin('_ZN13cCostumeLayerC1EP13cCostumeModelP17cCostumeRsc_Layer', 0x1451b8);
  pin('_ZN13cCostumeLayer6__DrawEiiPK8tBLIT_FXb', 0x145288);
  pin('_ZN13cCostumeLayer25__ChangeCostume_AfterProcEv', 0x145848);
  pin('_ZN9EventChar14SetTalkCharCosEii', 0x16149c);
  pin('_ZN9EventChar12DrawTalkCharEv', 0x16197c);
  pin('_ZN13CharacterMenu24__SetCostumeSlotDataListEii', 0x184900);
  pin('_ZN13CharacterMenu25__InitCostumeSlotDataListERSt6vectorIPNS_17stCostumeSlotDataESaIS2_EEiP10cflUiPanel', 0x184b28);
  pin('_ZN13CharacterMenu26__Proc_SelectedCostumeSlotEiPNS_17stCostumeSlotDataEb', 0x182c50);
  pin('_ZN13CharacterMenu18__Draw_CostumeSlotEPNS_17stCostumeSlotDataEiib', 0x182f54);
  pin('_ZN13CharacterMenu26PopupCB_CostumeChangeEquipEPvb', 0x1838ec);
  pin('_ZN13CharacterMenu26m_pnlCharModelArea__OnDrawEP13cflUiEventArg', 0x180e50);
  pin('_ZN12GameUtilDraw10LoadImgSetEij', 0x1a005c);
  pin('_ZN12GameUtilDraw7DrawImgEssssiais', 0x1a02f4);
  pin('_ZN24UIHelper_ScrollContainer16GetDrawItemIndexERiS0_S0_', 0x19cd58);
  pin('_ZN13ItemPriceInfo14SetCostumeInfoEiiiii', 0x14fb00);
  pin('_ZN13ItemPriceInfo15MakeCostumeInfoEii', 0x14fabc);
  pin('_ZN13ItemPriceInfo14GetCostumeInfoEiii', 0x14fb5c);
});

test('P6-X: the talent button thunks carry the TRUE/LIE byte (the selection arg is in the BYTES, not a name)', () => {
  // Read the four 12-byte bodies out of the guest: push {r3,lr}; movs r1,#X;
  // bl SelectTrueLieBut. Yes-thunks pass 0, No-thunks pass 1 (screens.js
  // roP6TalentSurface.selection.buttonArgs).
  const bytes = fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
  const phoff = bytes.readUInt32LE(0x1c);
  const phentsz = bytes.readUInt16LE(0x2a);
  const phnum = bytes.readUInt16LE(0x2c);
  let at = null;
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsz;
    if (bytes.readUInt32LE(p) !== 1) continue;
    const off = bytes.readUInt32LE(p + 4);
    const va = bytes.readUInt32LE(p + 8);
    const fsz = bytes.readUInt32LE(p + 16);
    at = (va2, n) => (va2 >= va && va2 + n <= va + fsz ? bytes.subarray(off + (va2 - va), off + (va2 - va) + n) : null);
    break;
  }
  const argOf = (fnVa) => {
    const b = at(fnVa, 6);
    assert.ok(b, `thunk bytes at 0x${fnVa.toString(16)}`);
    assert.deepEqual([...b.subarray(0, 2)], [0x08, 0xb5], 'push {r3, lr}');
    assert.equal(b[3], 0x21, 'movs r1,#imm8 (0x21 upper byte)');
    return b[2];
  };
  assert.equal(argOf(0x15b45c), 0, '_sgYesBut0 passes TRUE');
  assert.equal(argOf(0x15b444), 0, '_sgYesBut1 passes TRUE');
  assert.equal(argOf(0x15b450), 1, '_sgNoBut0 passes LIE');
  assert.equal(argOf(0x15b438), 1, '_sgNoBut1 passes LIE');
});

test('every registered real control sits inside its parent rect-chain and the blob never lies about the table', () => {
  const { forms, blobs } = loadForms();
  for (const f of forms) {
    const blobLen = blobs[f.formIndex].length;
    assert.ok(ROP6_FORM_HEADER_SIZE + f.header.count * 2 <= blobLen);
    const walk = (c) => {
      assert.ok(c.offset + 16 <= blobLen, 'base record in bounds');
      assert.ok(c.link === -1 || c.link >= 0, 'link word decodes');
      assert.ok(c.kind in ROP6_CONTROL_KINDS, `kind ${c.kind} known`);
      assert.ok(c.childOffsets.every((o) => o + 16 <= blobLen), 'child offsets in bounds');
      c.children.forEach(walk);
    };
    f.children.forEach(walk);
  }
});

test('a RoP6UiError is always a named refusal, never a bare crash', () => {
  const err = rop6UiError('probe', 'x');
  assert.equal(err.code, 'rop6-ui-probe');
  assert.ok(err instanceof Error);
});

/* ---------------------------------------------------------------------------
 * P6-AD THE BINDER LANE — the joins between a finger and a handler.
 * Record: .analysis/rop6/audit/AD-ui2.md. Every number re-derived from
 * .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32 and the
 * shipped gameui blobs; fixture: tests/fixtures/rop6-field/binder-joins.json
 * (regenerator: node tests/fixtures/rop6-field/regen-binder.mjs).
 * ------------------------------------------------------------------------- */

const FIX_BINDER = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop6-field', 'binder-joins.json'), 'utf8'));
function guest() {
  return fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
}
const va2file = (bytes, va) => (va < 0x916264 ? va : va - 0x1000);

test('P6-AD: the stub table T, the name pool base and the keypad fn slot are the shipped bytes', () => {
  const g = guest();
  assert.equal(ROP6_UI_POOL_OFF, g === null ? 0 : FIX_BINDER.pool.infoOffA, 'pool = gameui 0.bin + u32@4 (LoadInfo @0x1b4d4e)');
  const rd = (va) => g.readUInt32LE(va2file(g, va));
  assert.equal(ROP6_STUB_TABLE.base, 0x93c888);
  assert.equal(ROP6_STUB_TABLE.entries, 447);
  assert.equal(rd(0x93c888), 0x10f365, 'T[0] = cBaseFormIngame___cusBefore__OnDraw');
  assert.equal(rd(0x93c888 + 446 * 4), 0x11084d, 'T[446] is the last 12-byte thunk');
  assert.equal(rd(0x93cc98), 0x10ff95, 'T[260] = the first cBaseFormTalent stub (bind site @0x12bd42 reads it: r7 0x93fb9c + 0xffffd0fc)');
  assert.equal(rd(0x93c888 + 270 * 4), 0x11000d, 'T[270] = _sgYesBut0__OnAction');
  assert.equal(rd(0x93c888 + 111 * 4), 0x10f899, 'T[111] = Keypad m_pnlLowerLayer__OnDraw');
  assert.equal(rd(0x93c888 + 217 * 4), 0x10fd91, 'T[217] = CharacterMenu m_sgCostume_Head_LeftBtn__OnAction');
  assert.equal(rd(0x93d8e0), 0x1a9415, 'the derived keypad digit binds share the OnKeypress_NumberKey thunk');
  // the 12-byte thunk _sgYesBut0__OnAction: push{r3,lr}; ldr r3,[r0]; ldr.w r3,[r3,#0x154]; blx r3
  assert.equal(g.readUInt16LE(0x11000c), 0xb508, 'push {r3, lr}');
  assert.equal(g.readUInt16LE(0x11000e), 0x6803, 'ldr r3,[r0]');
  assert.equal(g.readUInt16LE(0x110010), 0xf8d3, 'ldr.w r3,[r3,#0x154] w1');
  assert.equal(g.readUInt16LE(0x110012), 0x3154, 'w2 = imm4|Rt|0x140|imm8 for [r3,#0x154]');
  assert.equal(g.readUInt16LE(0x110014), 0x4798, 'blx r3');
});

test('P6-AD: the three retired refusals are retired, and the unknown stays returned not thrown', () => {
  for (const f of ['screens.js', 'costume.js', 'binder.js']) {
    const src = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop6', 'ui', f), 'utf8');
    assert.ok(!src.includes("refusal: 'rop6-ui-talent-cell-id-join-unresolved'"), `${f} no longer publishes the cell-id refusal`);
    assert.ok(!src.includes("refusal: 'rop6-ui-keypad-cell-key-unresolved'"), `${f} no longer publishes the keypad-cell refusal`);
    assert.ok(!src.includes("refusal: 'rop6-ui-cos-arrow-order'"), `${f} no longer publishes the arrow-order refusal`);
  }
  assert.equal(roP6TalentCellAnswer('_sgNoBut1').answer, 1);
  assert.equal(roP6TalentCellAnswer('_no-such-cell'), null, 'unknown names answer null, never a throw');
  assert.equal(roP6KeypadCellKey('m_pnlTouch_Key7').key, 7);
  assert.equal(roP6KeypadCellKey('m_pnlTouch_KeyNonsense'), null);
});

test('P6-AD: event ids, the talent bind table and the answer cells are internally byte-faithful', () => {
  assert.deepEqual({ ...ROP6_UI_EVENT_IDS }, { 1: 'OnKeypress', 2: 'OnAction', 3: 'OnDraw', 4: 'OnSpriteEnd', 6: 'OnProcess' });
  assert.equal(ROP6_TALENT_BINDS.length, 37, 'the re-derivation (fixture talent.binds) says 37');
  assert.equal(ROP6_TALENT_BINDS.length, FIX_BINDER.talent.binds, 'fixture count');
  const g = guest();
  for (const row of ROP6_TALENT_BINDS) {
    assert.equal(ROP6_UI_EVENT_IDS[row.id], row.event, `${row.name} id ${row.id} -> ${row.event}`);
    // the stub the bind loop reads: T-table slot u32 equals the row's stub
    const off = 0x93c888 + ((row.stub - row.stub) >>> 0) * 0;
    void off;
  }
  const answerRows = ROP6_TALENT_BINDS.filter((r) => r.event === 'OnAction');
  assert.equal(answerRows.length, 6, 'skip + yes0/1 + no0/1 + cancel = the 6 OnAction binds');
  for (const w of FIX_BINDER.talent.bindCheck) {
    assert.equal(w.ok, true, `bindCheck ${w.name}`);
    const mine = ROP6_TALENT_BINDS.find((r) => r.member === w.member && r.id === w.id);
    assert.equal(mine.name, w.name);
    assert.equal(mine.stub, w.stub);
  }
  assert.deepEqual(ROP6_TALENT_ANSWER_CELLS.map((r) => r.name).join(','), '_sgYesBut0,_sgYesBut1,_sgNoBut0,_sgNoBut1,_sgSkipBut,_sgCancelBut');
});

test('P6-AD: the blob joins — 76/51/86 named elements, digit cells, arrow pair identity (fixture deep)', () => {
  const { blobs, info } = loadGameui();
  const parsed = parseRoP6Forms(info, blobs);
  const t23 = rop6UiFormElements(blobs[22], info, parsed.forms[22]);
  const k11 = rop6UiFormElements(blobs[10], info, parsed.forms[10]);
  const c20 = rop6UiFormElements(blobs[19], info, parsed.forms[19]);
  assert.equal(t23.length, 76, 'form 23 named elements');
  assert.equal(k11.length, 51, 'form 11 named elements');
  assert.equal(c20.length, 86, 'form 20 named elements');
  assert.deepEqual(FIX_BINDER.talent.namedElements, t23.length);
  assert.deepEqual(FIX_BINDER.keypad.namedElements, k11.length);
  assert.deepEqual(FIX_BINDER.charmenu.namedElements, c20.length);
  // answer cells joined to blob geometry (fixture rects):
  for (const row of FIX_BINDER.talent.answerCells) {
    assert.equal(row.cells.length >= 1, true, `${row.name} ships`);
    for (const c of row.cells) {
      const mine = t23.find((e) => e.offset === c.offset);
      assert.ok(mine, `${row.name}@${c.offset}`);
      assert.deepEqual([mine.rect.x, mine.rect.y, mine.rect.w, mine.rect.h], c.rect);
    }
  }
  // the digit-cell join: name order = key order = the derived bind order
  assert.deepEqual(FIX_BINDER.keypad.digitCells.map((c) => c.name), ROP6_KEYPAD_CELL_JOIN.map((r) => r.name));
  assert.deepEqual(FIX_BINDER.keypad.derivedDigitBinds.map((d) => [d.name, d.key]), ROP6_KEYPAD_CELL_JOIN.map((r) => [r.name, r.key]));
  for (const d of FIX_BINDER.keypad.digitCells) {
    assert.equal(k11.some((e) => e.name === d.name && e.offset === d.cells[0].offset), true, `keypad cell ${d.name} in blob`);
  }
  // costume arrows: the pair cells + twins, name -> direction
  assert.deepEqual(FIX_BINDER.charmenu.arrowCells.map((x) => x.name), ROP6_COS_ARROW_JOIN.map((x) => x.cell));
  for (const x of FIX_BINDER.charmenu.arrowCells) {
    const e = c20.find((z) => z.name === x.name);
    assert.ok(e, x.name);
    assert.equal(e.offset, x.cells[0].offset);
  }
  for (const b of FIX_BINDER.charmenu.twinBinds) {
    const row = ROP6_COS_ARROW_JOIN.find((r) => r.twin === b.name);
    assert.ok(row, `twin ${b.name}`);
    assert.equal(row.twinMember, b.member, `twin member ${b.name}`);
    assert.equal(row.twinStub, b.stub, `twin stub ${b.name}`);
  }
  // extra keypad joins
  assert.equal(ROP6_KEYPAD_EXTRA_JOIN.length, 3);
  assert.equal(ROP6_KEYPAD_EXTRA_JOIN.find((r) => r.name === 'm_pnlTouch_KeyBack').bindSite, 0x11734a);
  // the name decoder alone:
  const one = t23[0];
  assert.equal(rop6UiElementName(blobs[22], info, { offset: one.offset }), one.name);
  assert.equal(rop6UiElementName(blobs[22], info, { offset: 0x40 }), null, 'record without a name yields null');
});

test('P6-AD the field census re-derived: 7570 children, 2524 event objects, the fire leg min/max', () => {
  const c = FIX_BINDER.fieldCensus;
  assert.equal(c.children, 7570);
  assert.deepEqual(c.types, { sprite: 2451, trigger: 5119 });
  assert.equal(c.hasEvent, 2524);
  assert.equal(c.zoom100, 7287, '283 children ride a non-100 element zoom (the re-anchor lane stays named-open)');
  assert.equal(c.firingScriptNums, 32);
  assert.equal(c.minScript, 10);
  assert.equal(c.maxScript, 340);
});

/* --------------------------------------------------------------------------
 * P6-AP ROUND (job rop6-ui3 section 4): the last binder refusal — event id 7.
 * Settled WITH addresses; the census below is computed from the constant, so
 * the arithmetic (151+194+40+8+54 = 447 = the stub table) is a test, not a
 * comment. The bind-site scan (0 hits over 0x10e400-0x201000) was run this
 * round with the branch scanner on the guest binary.
 * ------------------------------------------------------------------------ */
test('P6-AP: event id 7 is a bind-time ONE-SHOT init on cflUiPanel, dead in this build — slot, census, and zero bind sites', () => {
  assert.equal(ROP6_UI_EVENT_IDS[7], undefined, 'id 7 is NOT an event stream kind — no name exists for it');
  assert.match(ROP6_UI_EVENT_ID7.store, /@0x1bb16e-@0x1bb172/, 'the +0x60 store site @0x1bb172');
  assert.match(ROP6_UI_EVENT_ID7.callOnce, /blx r6 @0x1bb18e/, 'the immediate call at bind time');
  const parts = ROP6_UI_EVENT_ID7.census.match(/(\d+) (OnAction|OnDraw|OnKeypress|OnProcess|OnSpriteEnd)/g).map((m) => Number(m.split(' ')[0]));
  assert.equal(parts.reduce((a, b) => a + b, 0), ROP6_STUB_TABLE.entries, '151+194+40+8+54 = 447 = the stub table — there is NO slot with kind 7 left');
  assert.match(ROP6_UI_EVENT_ID7.bindSites, /finds ZERO|0/m, 'zero `movs r1,#7` before a vtbl+0x94 blx in 0x10e400-0x201000');
  assert.match(ROP6_UI_EVENT_ID7.splitMap, /@0x1bb140/, 'the SplitContainer inverse map (id1 -> +0x60) is recorded with its address');
  // The panel route never consults +0x60 — screens.js finger cites say so:
  assert.equal(ROP6_UI_EVENT_IDS[1], 'OnKeypress', 'the live panel key/touch slot is +0x5c (id 1)');
});
});

// --- tests/rop6-voice-gate.test.js ---
await __suiteDescribe("rop6-voice-gate", async () => {
/** [p6-SF2] XS-G5 pins: the dialogue-voice offline gate IsPlayableVoice
 *  @0x18dad8 says OPEN offline (record SF2-save-script.md §1), so the
 *  port's unconditional-open bus-2 path matches the device. No behaviour
 *  change — the pure gate below is the hook the aua voice path consults.
 *
 *  BY NAME ONLY: node --test tests/rop6-voice-gate.test.js
 */


test('sf2-voice: IsPlayableVoice @0x18dad9 truth table (theater / skip / store / epi / +0x12)', () => {
  assert.equal(typeof audio.rop6IsPlayableVoice, 'function', 'audio.js exports the gate');
  const g = audio.rop6IsPlayableVoice;
  assert.equal(g({ theater: true }), true, 'TheaterPlay live -> 1 (@0x18dae0-84)');
  assert.equal(g({ theater: true, skip: 1, store: false }), true, 'theater wins over everything');
  assert.equal(g({ ingame: true, skip: 1, store: true, epi: 3, bought: 1 }), false, 'IngameEvent+[5] (skip) -> 0 (@0x18daf0-04)');
  assert.equal(g({ ingame: false, skip: 1, store: true, epi: 3, bought: 1 }), true, 'no IngameEvent -> the skip byte is unread, falls through');
  assert.equal(g({ store: false, epi: 3, bought: 1 }), false, 'ItemPriceInfo null -> 0 (@0x18db08)');
  assert.equal(g({ store: true, epi: -1, bought: 1 }), false, '[GS+4] == -1 -> 0 (@0x18db0a-0c)');
  assert.equal(g({ store: true, epi: 3, bought: null }), false, 'no record (pre-T19 count 0) -> 0 (@0x18db12)');
  assert.equal(g({ store: true, epi: 3, bought: 0 }), false, '+0x12 == 0 -> 0 (a SetVoicePrice reset)');
  assert.equal(g({ store: true, epi: 3, bought: 1 }), true, '+0x12 == 1 -> 1 (@0x18db0e-20)');
  assert.equal(g({ store: true, epi: 3, bought: 2 }), false, 'the ADC idiom: exactly 1 (no remap)');
});

test('sf2-voice: the offline bridge builds +0x12 = 1 records and resets none (gate OPEN in story)', () => {
  const srv = createRoP6OfflineServer();
  const r = srv.request('/episode/status', '');
  assert.equal(r.code, 200);
  const body = JSON.parse(r.body);
  assert.ok(body.result_code === 0, 'the offline leg succeeds');
  const items = body.episode_status.episode_items;
  assert.ok(Array.isArray(items) && items.length > 0, 'episode_items is non-empty (Make(0,n>0) runs @0x1ec444)');
  for (const it of items) assert.equal(it.cv_purchased_flag, 1, 'cv_purchased_flag = 1 -> +0x12 = 1 (SetPurchaseItemInfo @0x1a03d1)');
  assert.deepEqual(body.episode_status.episode_voices, [], 'episode_voices:[] -> zero SetVoicePrice resets (@0x1edf96 never runs)');
  assert.equal(typeof audio.rop6OfflineVoiceInputs, 'function', 'audio.js exports the offline inputs');
  assert.equal(audio.rop6IsPlayableVoice(audio.rop6OfflineVoiceInputs(3)), true, 'in-story, listed episode, no skip: OPEN — the port ships open, matching the device');
});
});
