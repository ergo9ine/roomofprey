/** [P6-C05] P6-B017: the Talent Cancel pause on the HOST (src/app.js), run from the production source.
 *  Three app.js blocks (the pause/popup block, the overlay router, the Talent finger) run in a vm context (the
 *  rop6-scratch-input / rop6-theater-touch precedent), driven like rop6TkTickBody: play.tick({eventPaused:
 *  rop6EventPaused()}), then rop6PopupStep() (rop6SurfacesFrame's first call), then rop6TkRun += 1 (frame()).
 *  Native values (THEATER, P6-B017 design §1): the pause starts on the tick after the Cancel (ShowForm<CommonPop>
 *  @0x1e1296, IsInGameEventPause form 3 @0x1e6072); it ends 10 ticks after the Restart press (SetState(2) @0x1e058c
 *  -> _sgPopBack set 12 data 2 = 10 cuts, fade re-armed 100 @0x1e0166, NextCut end @0x24dcc6, PopCloseCB @0x1e0278 +
 *  SetDead @0x1e029c); a mode-2 press plays only talent_popup_cancel (@0x1e0596-@0x1e05f0); the open plays
 *  popup_center_show (@0x1e0366) then talent_cancel_btn (@0x1ad78a) after ONE ChStopSound(2,0) (@0x1abb8e); under the
 *  popup no Talent element gets a touch (ProcessInputEvent_Touch @0x23df4c-@0x23df76, capture dropped @0x23e08e). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { getRoP6Text } from '../src/game/rop6/tables.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { mountRoP6Popup, showRoP6Popup, stepRoP6Popup, tapRoP6Popup, closeRoP6Popup } from '../src/ui/rop6/popup.js';
import { ROP6_TALENT_UI_TICKS as T } from '../src/game/rop6/talent-ui.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const section = (from, to, src = APP) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `${from.trim()} .. ${to.trim()}`);
  return src.slice(a, b);
};
const HOST = [
  section('    let rop6IngTalentPop = null;', '    const rop6TalkMountReady = () => {'),
  section('    const rop6OverlayTap = (dx, dy) => {', '    const rop6OptRate = {'),
  section('    const rop6IngTalentModalText = () => {', '    const rop6TlPublish = (v) => {'),
  section('    let pointerDown = null;', '    const onPointerCancel = () => {'),
];
const FB3 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_2.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const FORM3 = parseRoP6Form(FB3, { formIndex: 2 });
const CANCEL_TWIN = { x: -2, y: -2, w: 104, h: 104 }; // form 23 _pnlTCancelBut @2920, anchored (rop6AdjustFormTree)
const SURFACE = { width: 1280, height: 768 };
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const STAMP = /^open:(\d+):st(-?\d+)\|closing:(\d+):([01])\|end:(\d+):close:resumed:st(-?\d+)$/;

/** The host blocks over `play`; `ui` records titleHosts.audio.playUISound names in call order. */
function host(play, { boot = { tables: { sheets: {} } }, formReady = true } = {}) {
  const ui = [];
  const listeners = new Map();
  const canvas = { dataset: {}, addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, []); listeners.get(t).push(f); }, removeEventListener() {} };
  const ctx = vm.createContext({
    canvas, play, boot, getRoP6Text, mode: 'play', gate: { isCurrent: () => true }, token: 1, rop6TkRun: 0,
    rop6Ov: { popupMount: null, popup: null, popupPending: null, popupOpt: null, talk: null, mono: null, monoPending: null, banner: null, itempop: null, skipui: null, hintShown: [], missionIndent: null },
    rop6DsSet: (k, v) => { canvas.dataset[k] = v; },
    rop6FetchForm: () => (formReady ? { st: 'ready', form: FORM3, bytes: FB3 } : { st: 'loading' }), rop6InfoBytes: INFO,
    mountRoP6Popup, showRoP6Popup, stepRoP6Popup, tapRoP6Popup, closeRoP6Popup,
    titleHosts: { audio: { playUISound: (n) => { ui.push(n); return { op: /^talent_/.test(n) ? 'ui-unknown' : 'ui-play', name: n }; } } },
    rop6FormBlobs: new Map(), rop6LinkedUiSounds: () => new Map(),
    ROP6_TL_UI_STATES: new Set([0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    rop6TlRect: (n) => (n === '_pnlTCancelBut' ? CANCEL_TWIN : null),
    rop6TlIn: (x, y, r) => r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h,
    rop6TlPairCells: () => ({ yes: { x: 329, y: 300, w: 220, h: 180 }, no: { x: 719, y: 300, w: 220, h: 180 } }),
    rop6PpTakeTrail: () => null, rop6ToDesign: (p) => p, canvasPoint: (ev) => ({ x: ev.x, y: ev.y }),
    rop6GuestInputAllowed: () => true, rop6ItemPopTap: () => {}, rop6ApplyOptionIntent: () => {},
    rop6MgScratchPointer: null, rop6TqClaim: null, rop6BacklogOv: { screen: null }, rop6PpMenu: null, rop6PpInven: null, rop6ChoiceCapture: null,
  });
  for (const s of HOST) vm.runInContext(s, ctx);
  vm.runInContext("canvas.addEventListener('pointerdown', onPointerDown); canvas.addEventListener('pointerup', onPointerUp);", ctx);
  const run = (s) => vm.runInContext(s, ctx);
  const tick = () => { const r = ctx.play.tick({ eventPaused: run('rop6EventPaused()') }); run('rop6PopupStep()'); ctx.rop6TkRun += 1; return r; };
  const fire = (type, ev) => { for (const fn of listeners.get(type) || []) fn(ev); };
  const tap = (x, y, pointerId = 1) => {
    fire('pointerdown', { x, y, pointerId, pointerType: 'touch', buttons: 1 });
    fire('pointerup', { x, y, pointerId, pointerType: 'touch', buttons: 0 });
  };
  const pressRestart = () => { const h = ctx.rop6Ov.popup.hits.find((x) => x.button === 'restart'); return run(`rop6OverlayTap(${h.x + (h.w >> 1)}, ${h.y + (h.h >> 1)})`); };
  return { ctx, run, tick, fire, tap, ui, canvas, pressRestart };
}
/** A loop stand-in that records the host's verbs (the host block is what is under test here). */
function fakePlay(view) {
  const calls = { pause: 0, close: 0, swipes: [] };
  const p = {
    view, calls,
    tick: (o) => ({ status: 'running', paused: o && o.eventPaused === true ? 'event' : undefined, waits: ['talk'] }),
    waits: () => ['talk'],
    talentView: () => p.view,
    talentPauseTextAndVoice: () => { calls.pause += 1; return { status: 'paused', stopVoice: true }; },
    talentPopClose: () => { calls.close += 1; return { status: 'resumed' }; },
    talentSwipe: (dx, dy) => { calls.swipes.push([dx, dy]); return { status: 'stopped' }; },
  };
  return p;
}
const V6 = { alive: true, state: 6, cancel: true, select: null, talk: { stop: null } };

test('P6-C05 host source pins: the tick feeds rop6EventPaused, the Cancel uses the loop verb, no app-local pause flag or second channel-2 stop is left', () => {
  assert.equal((APP.match(/r = play\.tick\(\{ eventPaused: rop6EventPaused\(\) \}\)/g) || []).length, 1, 'one production tick, fed by the host predicate');
  assert.doesNotMatch(section('    const rop6TkTickBody = () => {', '    const frame = (ts) => {'), /play\.tick\(\)/, 'no unpaused tick call left in the tick body');
  assert.equal(/\brop6IngTalentPause\b/.test(APP), false, 'the app-local flag is retired');
  const open = section('    const rop6IngTalentCancelOpen = () => {', '    const rop6TlTapAt = (x, y) => {');
  assert.equal(open.includes('stopChannel('), false, 'boot talentPauseTextAndVoice is the only channel-2 stop of the Cancel');
  assert.doesNotMatch(APP, /play\.audio\.stopChannel\(\s*2\s*,/, 'boot talentPauseTextAndVoice is the only channel-2 stop of the Cancel');
  assert.equal(APP.includes('EventTalent+0x3b'), false, 'the byte is gClEFont+0x3b (GOT 0x9ef904 -> 0xa06a44)');
  assert.ok(open.indexOf('play.talentPauseTextAndVoice()') > 0 && open.indexOf('play.talentPauseTextAndVoice()') < open.indexOf('rop6PopupOpen('), 'PauseTextAndVoice runs before ShowPopup_Restart (@0x1ad756 before @0x1ad776)');
  const tl = section('// [p6-TL] TL1 frame:', '// [p6-SF2] XS-G8:');
  assert.ok(tl.indexOf('rop6TlPaint(tlv)') >= 0 && tl.indexOf('rop6PopupPaint(rop6Ov.popup)') > tl.indexOf('rop6TlPaint(tlv)'), 'the restart CommonPop paints over the Talent form');
  assert.match(section('    const rop6PopupPaint = (pop) => {', '    const rop6TxtOverlays = () => {'), /pop\.phase !== 'closing'/, 'SetState(2) hides the texts at the press (@0x1e0136-@0x1e0164)');
});

test('P6-C05 host: Cancel -> pause -> Restart during the opening still closes in exactly 10 paused ticks (SetState(2) re-arms fade 100 @0x1e0166)', () => {
  const p = fakePlay(V6);
  const h = host(p);
  h.ctx.rop6TkRun = 100;
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.equal(p.calls.pause, 1);
  assert.deepEqual(h.ui, ['popup_center_show', 'talent_cancel_btn'], 'SetPopupValue tail @0x1e0366, then ActionCancelBut tail @0x1ad78a');
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:100:st6');
  const pop = h.ctx.rop6Ov.popup;
  assert.deepEqual([pop.kind, pop.short, pop.hits.map((x) => [x.name, x.x, x.y, x.w, x.h])], ['restart', 2, [['_sgRestart', 514, 363, 263, 81]]]);
  for (let i = 0; i < 3; i += 1) assert.equal(h.tick().paused, 'event');
  assert.deepEqual([pop.phase, pop.fade], ['opening', 30]);
  assert.equal(h.pressRestart(), true);
  assert.deepEqual([pop.phase, pop.fade, h.canvas.dataset.rop6TalentTap], ['closing', 100, 'restart:closing:1']);
  assert.deepEqual(h.ui.slice(2), ['talent_popup_cancel'], 'PressButton mode-2 leg only, never popup_center_press_yes');
  for (let i = 1; i <= 10; i += 1) assert.equal(h.tick().paused, 'event', `close tick ${i}`);
  assert.equal(h.ctx.rop6Ov.popup, null);
  assert.equal(p.calls.close, 1, 'PopCloseCB once, at the close-motion end');
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:100:st6|closing:103:1|end:113:close:resumed:st6');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');
  assert.equal(h.tick().paused, undefined, 'the 11th tick after the press runs unpaused');
});

test('P6-C05 host: a Cancel before the form-3 blob is resident opens nothing and pauses nothing (no deferred un-paused restart popup)', () => {
  const p = fakePlay(V6);
  const h = host(p, { formReady: false });
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:swallowed:blobs-pending');
  assert.deepEqual([p.calls.pause, h.ctx.rop6Ov.popup, h.ctx.rop6Ov.popupPending, h.run('rop6EventPaused()')], [0, null, null, false]);
});

test('P6-C05 host: leaving play with the popup up runs PopCloseCB (the latch never strands)', () => {
  const p = fakePlay(V6);
  const h = host(p);
  h.run('rop6TlTapAt(50, 50)');
  h.tick();
  assert.equal(h.run("rop6IngTalentPopEnd('mode')"), true);
  assert.deepEqual([p.calls.close, h.ctx.rop6Ov.popup, h.run('rop6EventPaused()')], [1, null, false]);
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:0:st6|end:2:mode:resumed:st6');
});

test('P6-C05 host [TAL-05]: map-8 Q1 — Cancel at digit 9, 300 paused host ticks, Restart, 10 closing ticks, digit 8 after 30 unpaused ticks, TRUE -> 8361 (never 8363)', async () => {
  const stops = [];
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true, audio: { tick() {}, stopChannel(c, a) { stops.push([c, a]); } } });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8350).status, 'running');
  const h = host(loop, { boot });
  const open = () => { const v = loop.talentView(); return !!(v && v.select && v.select.phase === 'open'); };
  for (let i = 0; i < 3000 && !open(); i += 1) { const r = h.tick(); if ((r.waits || []).includes('text')) loop.advanceText(); }
  assert.equal(loop.frame, 427, 'Q1 opens on frame 427 (P6-B015 L1)');
  assert.deepEqual([loop.talentView().select.digit, loop.talentView().select.ring], [9, 0]);
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.deepEqual(stops, [[2, 0]], 'one ChStopSound(2,0)');
  assert.deepEqual(h.ui, ['popup_center_show', 'talent_cancel_btn']);
  assert.equal(loop.talentView().fontPaused, true);
  const path0 = loop.crossState().path.length;
  for (let i = 0; i < 300; i += 1) {
    assert.equal(h.tick().paused, 'event');
    assert.deepEqual(loop.events(), [], 'no op runs under the modal (RunOneTickImpl @0x19842e)');
  }
  const q = loop.talentView().select;
  assert.deepEqual([q.phase, q.digit, q.ring], ['open', 9, 0], 'DrawTimer held (DrawEventSprite, @0x1ac3d2)');
  assert.equal(loop.crossState().path.length, path0);
  assert.equal(h.pressRestart(), true);
  assert.deepEqual(h.ui, ['popup_center_show', 'talent_cancel_btn', 'talent_popup_cancel']);
  for (let i = 1; i <= 10; i += 1) assert.equal(h.tick().paused, 'event', `close tick ${i}`);
  assert.equal(h.ctx.rop6Ov.popup, null);
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:427:st7|closing:727:1|end:737:close:resumed:st7');
  assert.equal(loop.talentView().fontPaused, false, 'PopCloseCB @0x1ab09e');
  let n = 0;
  while (loop.talentView().select.digit === 9 && n < 100) { h.tick(); n += 1; }
  assert.equal(n, T.TIMER_RING, 'the ring resumes from cut 0: 30 DrawTimer passes (set 145 data 0)');
  assert.equal(loop.talentPress(0).status, 'pressed');
  for (let i = 0; i < T.BUTTON_OUT + 2; i += 1) h.tick();
  const p6 = loop.crossState().path;
  assert.ok(p6.includes('verdict:talent:8361'), p6.join('>'));
  assert.equal(p6.includes('verdict:talent:8363'), false);
});

/** The 26 belt through the host: modalOnEvent / modalOnView pick the Cancel moment, `hold` paused ticks, then Restart. */
async function beltHost(key, stops, { modalOnEvent = null, modalOnView = null, hold = 0, stopWhen = null, maxTicks = 9000 } = {}) {
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true });
  loop.loadDefOffset(26000, false);
  assert.equal(loop.startBlock(26351).status, 'running');
  const h = host(loop, { boot });
  const obs = { frames: {}, swipes: [], presses: [], modal: null };
  let cur = null;
  let want = null;
  let phase = 'idle';
  let held = 0;
  for (let i = 0; i < maxTicks; i += 1) {
    const r = h.tick();
    for (const e of loop.events()) {
      if (e.k !== 'talk-lane') continue;
      obs.frames[`op${e.op}:${e.block}`] ??= loop.frame;
      if (e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
      if (e.op === 147) { const s = e.bytes[20] | (e.bytes[21] << 8); want = stops.has(s) ? { s, done: false } : null; }
      if (phase === 'idle' && modalOnEvent && modalOnEvent(e)) phase = 'want';
    }
    const v = loop.talentView();
    if (phase === 'idle' && modalOnView && modalOnView(v)) phase = 'want';
    if (phase === 'want') {
      obs.modal = { cancel: h.run('rop6TlTapAt(50, 50)'), st: v.state, talk: JSON.stringify(v.talk) };
      phase = 'hold';
    } else if (phase === 'hold') {
      held += 1;
      if (held >= hold) { obs.modal.same = JSON.stringify(loop.talentView().talk) === obs.modal.talk; h.pressRestart(); phase = 'closing'; }
    } else if (phase === 'closing' && !h.ctx.rop6Ov.popup) {
      obs.modal.stamp = h.canvas.dataset.rop6TalentPop;
      phase = 'done';
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    else if ((r.waits || []).includes('choice')) loop.answerChoice(0);
    if (!h.run('rop6EventPaused()')) {
      if (want && !want.done && v && v.talk && v.talk.stop && v.talk.stop.armed) { obs.swipes.push({ s: want.s, r: loop.talentSwipe(0, 140).status }); want.done = true; }
      if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') { loop.talentPress(key[cur.T] ?? 0); obs.presses.push(cur.T); cur.pressed = true; }
    }
    if (stopWhen && stopWhen(obs)) break;
    if (r.status === 'done' && !(v && v.alive) && obs.presses.length) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, obs };
}
const KEY_26 = { 361: 1, 371: 1, 381: 1, 401: 1, 421: 1, 431: 1, 451: 1 };

test('P6-C05 host [TALENT-01]: map-26 belt — the modal on 26440\'s first op146 held 378 ticks shifts the 26440 op147 by 378+10 and the mandatory stop still wins (26341, switch 1026)', async () => {
  const stops = new Set([397, 341]);
  const { loop: ctlLoop, obs: ctl } = await beltHost(KEY_26, stops);
  const { loop, obs } = await beltHost(KEY_26, stops, { modalOnEvent: (e) => e.op === 146 && e.block === 26440, hold: 378 });
  assert.equal(obs.modal.cancel, 'cancel:paused');
  assert.equal(obs.modal.st, 6, 'SetTalk state');
  assert.equal(obs.modal.same, true, 'the typed run, the box and the stop stay as they were (gClEFont+0x3b + IsInGameEventPause)');
  const m = STAMP.exec(obs.modal.stamp);
  assert.ok(m, obs.modal.stamp);
  assert.deepEqual([+m[3] - +m[1], +m[5] - +m[3], +m[2], +m[6]], [378, 10, 6, 6]);
  assert.equal(obs.frames['op147:26440'] - ctl.frames['op147:26440'], 388, `${ctl.frames['op147:26440']} -> ${obs.frames['op147:26440']}`);
  assert.deepEqual(obs.swipes, [{ s: 397, r: 'stopped' }, { s: 341, r: 'stopped' }]);
  assert.deepEqual(loop.crossState().path.filter((x) => x.startsWith('verdict:')), ctlLoop.crossState().path.filter((x) => x.startsWith('verdict:')));
  assert.equal(loop.gameSwitch().getSwitchEvent(1026), 1);
});

test('P6-C05 host [TALENT-01]: the 26365 attack (state 10) holds under 50 paused ticks and the 10-tick close; 26370 comes 60 frames later', async () => {
  const stop370 = (o) => o.frames['op146:26370'] !== undefined;
  const { obs: ctl } = await beltHost({ 361: 0, 364: 1 }, new Set(), { stopWhen: stop370, maxTicks: 3000 });
  const { obs } = await beltHost({ 361: 0, 364: 1 }, new Set(), { modalOnView: (v) => !!(v && v.state === 10), hold: 50, stopWhen: stop370, maxTicks: 3000 });
  assert.equal(obs.modal.cancel, 'cancel:paused');
  assert.equal(obs.modal.st, 10, 'the Cancel lands inside the op148 attack');
  const m = STAMP.exec(obs.modal.stamp);
  assert.ok(m, obs.modal.stamp);
  assert.deepEqual([+m[2], +m[6], +m[3] - +m[1], +m[5] - +m[3]], [10, 10, 50, 10], 's10 counter behind IsInGameEventPause (@0x1ace3c/@0x1ace44) through the whole popup life');
  assert.deepEqual([ctl.frames['op148:26365'], obs.frames['op148:26365']], [888, 888]);
  assert.equal(obs.frames['op146:26370'] - ctl.frames['op146:26370'], 60, `${ctl.frames['op146:26370']} -> ${obs.frames['op146:26370']}`);
});

const V8_ARMED = { alive: true, state: 8, cancel: true, select: null, talk: { stop: { armed: true, act: false, k: 30 } } };

test('P6-C05 host [TALENT-02]: under the modal the Talent finger is dead (focus = CommonPop: ProcessInputEvent_Touch @0x23df4c-@0x23df76; capture dropped @0x23e08e); after the close a new gesture swipes again', () => {
  const p = fakePlay(V6);
  const h = host(p);
  h.fire('pointerdown', { x: 100, y: 100, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(h.run('rop6TlDown'), { x: 100, y: 100 }, 'a gesture captured before the Cancel');
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.equal(h.run('rop6TlDown'), null, 'SetFocusedForm drops the capture');
  p.view = V8_ARMED; // synthetic: an armed stop under the modal (the paused script cannot reach op147; the guard is the focus rule)
  h.fire('pointermove', { x: 100, y: 300, pointerType: 'touch', buttons: 1 });
  h.fire('pointerdown', { x: 100, y: 100, pointerType: 'touch', buttons: 1 });
  h.fire('pointermove', { x: 100, y: 300, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(p.calls.swipes, [], 'no swipe through the modal');
  assert.equal(h.run('rop6TlDown'), null);
  assert.equal(h.run('rop6TlTapAt(640, 300)'), 'swallow:modal');
  h.pressRestart();
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.run('rop6EventPaused()'), false);
  h.fire('pointerdown', { x: 100, y: 100, pointerType: 'touch', buttons: 1 });
  h.fire('pointermove', { x: 100, y: 300, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(p.calls.swipes, [[0, 200]], 'control: the same gesture after the close is a swipe');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'swipe:stopped');
});

test('P6-C05 host [TALENT-02 A-01]: a touch begun under the closing CommonPop (or held across Cancel open+close) never answers Talent when released after SetDead (@0x23de90, [cflUi+0x1c]==0)', async () => {
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8350).status, 'running');
  const h = host(loop, { boot });
  const open = () => { const v = loop.talentView(); return !!(v && v.select && v.select.phase === 'open'); };
  for (let i = 0; i < 3000 && !open(); i += 1) { const r = h.tick(); if ((r.waits || []).includes('text')) loop.advanceText(); }
  assert.equal(loop.talentView().select.phase, 'open');
  const yes = { x: 439, y: 390 };
  const no = { x: 829, y: 390 };

  // 1. DOWN over TRUE during the 10-tick CommonPop close motion, UP after SetDead: must not answer TRUE (8361).
  h.tap(50, 50, 1);
  for (let i = 0; i < 10; i += 1) h.tick();
  const restart = h.ctx.rop6Ov.popup.hits.find((x) => x.button === 'restart');
  h.tap(restart.x + (restart.w >> 1), restart.y + (restart.h >> 1), 1);
  assert.equal(h.ctx.rop6Ov.popup.phase, 'closing');
  h.fire('pointerdown', { ...yes, pointerId: 1, pointerType: 'touch', buttons: 1 });
  assert.equal(h.run('rop6TlDown'), null, 'DOWN under closing CommonPop captures no Talent element (@0x23df4c-@0x23df76)');
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.ctx.rop6Ov.popup, null);
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');
  h.fire('pointerup', { ...yes, pointerId: 1, pointerType: 'touch', buttons: 0 });
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['open', null], 'UP after CommonPop dies does not re-hit-test TRUE (@0x23de90)');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');
  for (let i = 0; i < 20; i += 1) h.tick();
  assert.equal(loop.crossState().path.includes('verdict:talent:8361'), false);

  // 2. DOWN over LIE during the 10-tick CommonPop close motion, UP after SetDead: must not answer LIE (8362).
  h.tap(50, 50, 2);
  for (let i = 0; i < 10; i += 1) h.tick();
  h.tap(restart.x + (restart.w >> 1), restart.y + (restart.h >> 1), 2);
  assert.equal(h.ctx.rop6Ov.popup.phase, 'closing');
  h.fire('pointerdown', { ...no, pointerId: 2, pointerType: 'touch', buttons: 1 });
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.ctx.rop6Ov.popup, null);
  h.fire('pointerup', { ...no, pointerId: 2, pointerType: 'touch', buttons: 0 });
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['open', null], 'UP after CommonPop dies does not re-hit-test LIE (@0x23de90)');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');

  // 3. A finger pressed on Talent before Cancel opens loses [cflUi+0x1c] on SetFocusedForm (@0x23e08e); its UP after close is also dead.
  h.fire('pointerdown', { ...yes, pointerId: 3, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(h.run('rop6TlDown'), yes);
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.equal(h.run('rop6TlDown'), null);
  for (let i = 0; i < 10; i += 1) h.tick();
  h.pressRestart();
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.ctx.rop6Ov.popup, null);
  h.fire('pointerup', { ...yes, pointerId: 3, pointerType: 'touch', buttons: 0 });
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['open', null]);

  // 4. Control: a fresh gesture begun and released after CommonPop is dead answers TRUE -> 8361.
  h.tap(yes.x, yes.y, 4);
  assert.equal(h.canvas.dataset.rop6TalentTap, 'true:pressed');
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['out', 0]);
  for (let i = 0; i < T.BUTTON_OUT + 2; i += 1) h.tick();
  assert.ok(loop.crossState().path.includes('verdict:talent:8361'));
});

