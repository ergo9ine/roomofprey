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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { createRoP6TalentUi, ROP6_TALENT_UI_TICKS } from '../src/game/rop6/talent-ui.js';
import * as talentUiModule from '../src/game/rop6/talent-ui.js'; // the fix-round exports, read by name (absent = that test fails, not the file)
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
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


