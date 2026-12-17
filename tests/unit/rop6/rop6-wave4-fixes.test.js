// Wave 4 regression suite: Mist Theater play dispatch, play paint/host lanes,
// and the Forms 43..56 UI/host wiring pinned against the real staged blobs,
// catalogs and server stubs (same wiring as rop6-ui-theater-wave1).
//   core/theater-play: every stage event group folds, printAdvance preserves
//     talk, createRoP6TheaterPlay pause/prev/next/restart, the host tick gate.
//   render/theater-paint + ui-art-host: play-stage resolution from paramLists,
//     play transport controls, field/portrait paint hooks, Form 49 header.text,
//     edit-mode chrome (43/44/48/54), Form 46 pager, Form 50 live value,
//     Form 51 spoiler levels + %d notice, Form 52 declare, Form 54 talk thumb.
//   ui/theater + host/theater + host/hub-menus + render/play-overlay:
//     enter() keys/paramLists, Form 45 export queue + .theater download,
//     Form 47 host routing, hub-menus returnTo:'theater' -> tmResume,
//     Form 50 preserved initial/value on null/undefined confirm,
//     Form 51 spoiler cycle + EntryHelp, overlay popupNotice dismissal.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { buildRoP6TheaterBundle, parseRoP6TheaterBundle, importIntoRoP6TheaterState } from '../../../src/packs/rop6/core/theater-bundle.js';
import {
  applyRoP6TheaterPlayEvent, createRoP6TheaterPlay, createRoP6TheaterPlayStage,
} from '../../../src/packs/rop6/core/theater-play.js';
import { createRoP6TheaterServer } from '../../../src/packs/rop6/core/theater-server.js';
import { createRoP6TheaterState } from '../../../src/packs/rop6/core/theater-state.js';
import {
  planRoP6TheaterScreen, planRoP6TheaterListRows, planRoP6TheaterPopup50,
  resolveRoP6TheaterPlayStage, rop6TheaterSpoilerText, roP6TheaterListGeom,
} from '../../../src/packs/rop6/render/theater-paint.js';
import { rop6PaintTheaterArt, theaterChromeNames } from '../../../src/packs/rop6/render/ui-art-host.js';
import { rop6HandleOverlayPopupClose, rop6TriggerTheaterExport } from '../../../src/packs/rop6/render/play-overlay.js';
import { createRop6TheaterHost } from '../../../src/packs/rop6/host/theater.js';
import { createRop6HubMenusHost } from '../../../src/packs/rop6/host/hub-menus.js';
import { createRop6HostState, rop6StepTheaterPlayTick } from '../../../src/packs/rop6/host/state.js';
import {
  mountRoP6Theater, ROP6_THEATER_PLAY_CONTROLS, ROP6_THEATER_SPOILER_KEYS,
} from '../../../src/packs/rop6/ui/theater.js';
import { ROP6_THEATER_GATE_OPEN, buildRoP6TheaterParamLists } from '../../../src/packs/rop6/ui/theater-editor-schema.js';

const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const here = path.dirname(fileURLToPath(__TESTS_URL));
const ASSETS6 = path.join(here, '..', 'public', 'assets6');
const BLOBS = path.join(ASSETS6, 'blobs', 'gameui.png');
const XLSX = path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin');

let CACHED = null;
function loadTheater() {
  if (CACHED) return CACHED;
  const info = new Uint8Array(fs.readFileSync(path.join(BLOBS, '0.bin')));
  const blobs = {};
  for (let id = 43; id <= 56; id += 1) blobs[id] = new Uint8Array(fs.readFileSync(path.join(BLOBS, `1_${id - 1}.bin`)));
  const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(XLSX)));
  CACHED = { info, blobs, tables };
  return CACHED;
}

function mountUi(cash = 0) {
  const { info, blobs, tables } = loadTheater();
  const serverState = createRoP6TheaterState();
  const server = createRoP6TheaterServer(serverState, {
    cash,
    buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
  });
  const tm = mountRoP6Theater({
    blobs, infoBytes: info, server, play: { createRoP6TheaterPlay },
    tables, gate: ROP6_THEATER_GATE_OPEN,
  });
  return { tm, server, serverState, tables };
}

function center(rect) {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function tapCenter(tm, rect, text) {
  const c = center(rect);
  return tm.tap(c.x, c.y, text);
}

function tapName(tm, name, text) {
  const r = tm.touchRect(name);
  assert.ok(r, `rect ${name} on screen ${tm.state.screen}`);
  return tapCenter(tm, r, text);
}

function tapRow(tm, twin, row) {
  const r = tm.rowTouchRect(twin, row);
  assert.ok(r, `row ${twin}#${row} on screen ${tm.state.screen}`);
  return tapCenter(tm, r);
}

/** enter -> create story -> create scene -> 43 -> edit story -> 48. */
function toForm48(tm, storyTitle = 'wave4-story', sceneTitle = 'wave4-scene') {
  tm.enter();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  assert.equal(tm.state.popup?.form, 50, 'story-create popup');
  tapName(tm, 'm_pnlTouch_CreateBtn', storyTitle);
  tapName(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tapRow(tm, 'm_pnlSceneItem_Touch_CreateBtn', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', sceneTitle);
  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 0);
  assert.equal(tm.state.screen, 48, 'landed on SceneInStory (48)');
  return tm;
}

function fakeHost(tm, extra = {}) {
  const texts = [];
  const runs = [];
  const fills = [];
  const fieldCalls = [];
  const portraitCalls = [];
  const ctx2d = {
    globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
    save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, fill: this.fillStyle }); },
    strokeRect() {}, drawImage() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {},
    closePath() {}, clip() {}, rect() {},
  };
  return {
    ctx2d,
    canvas: { width: 1280, height: 768 },
    ensureSprite() { return null; },
    ensureImage() { return null; },
    spriteSetsToParsed() { return []; },
    images: new Map(),
    paintCtx() { return ctx2d; },
    fetchForm(index) {
      const m = tm.mounted.get(index + 1);
      return m ? { st: 'ready', form: m.form, bytes: m.bytes } : { st: 'loading' };
    },
    infoBytes() { return loadTheater().info; },
    blitSteady() { return 'ready'; },
    fontReady() { return false; },
    fallbackText(text, x, y, size, color, align) {
      const s = String(text);
      texts.push(s);
      runs.push({ text: s, x, y, align, fill: color, via: 'fallback' });
    },
    drawText(d) {
      const s = String(d.text);
      texts.push(s);
      runs.push({ text: s, x: d.x, y: d.y, w: d.w, align: d.align, fill: d.fill, via: 'drawText' });
    },
    fallbackRect() {},
    cssOf() { return '#ffffff'; },
    paintTheaterField(mapId, camera, tick) {
      fieldCalls.push({ mapId, camera, tick });
      return true;
    },
    paintTheaterPortraits(chars, tick) {
      portraitCalls.push({ chars, tick });
      return true;
    },
    texts, runs, fills, fieldCalls, portraitCalls,
    ...extra,
  };
}

function paintState(tm, state, extra = {}) {
  const ops = planRoP6TheaterScreen(state, tm.mounted);
  const host = fakeHost(tm, extra);
  const ink = rop6PaintTheaterArt(host, { state, ops, tick: 0 });
  return { ops, host, ink };
}

/** Mock `document.createElement('a')` + `URL.createObjectURL` for export legs. */
function installDomMocks() {
  const anchors = [];
  const doc = {
    createElement(tag) {
      const el = {
        tagName: String(tag).toUpperCase(), href: '', download: '', style: {}, clicks: 0, removed: false, appended: false,
        click() { this.clicks += 1; },
        remove() { this.removed = true; },
      };
      anchors.push(el);
      return el;
    },
    body: {
      appendChild(el) { el.appended = true; },
    },
    getElementById: () => null,
  };
  const hadDoc = 'document' in globalThis;
  const prevDoc = globalThis.document;
  const prevCreate = URL.createObjectURL;
  const prevRevoke = URL.revokeObjectURL;
  globalThis.document = doc;
  URL.createObjectURL = () => 'blob:wave4-export';
  URL.revokeObjectURL = () => {};
  return {
    anchors,
    restore() {
      if (hadDoc) globalThis.document = prevDoc;
      else delete globalThis.document;
      if (prevCreate) URL.createObjectURL = prevCreate;
      if (prevRevoke) URL.revokeObjectURL = prevRevoke;
      else delete URL.revokeObjectURL;
    },
  };
}

/* ------------------------------------------------------------------ */
/* 1. core/theater-play: stage folding for every event group           */
/* ------------------------------------------------------------------ */

test('wave4 theater-play stage: applyRoP6TheaterPlayEvent folds bg/char/costume/text/fade/cover/camera/shock/bool-fx/blend/fx groups', () => {
  const s = createRoP6TheaterPlayStage();
  assert.deepEqual(s.bg, { mapId: null, overlayMode: 0 }, 'fresh bg');
  assert.deepEqual(s.chars, [], 'fresh chars');
  assert.equal(s.talk, null, 'fresh talk');
  assert.equal(s.mono, null, 'fresh mono');
  const ev = (t, args = []) => {
    const out = applyRoP6TheaterPlayEvent(s, { t, ci: 0, args, ri: 0 });
    assert.equal(out, s, `${t} mutates and returns the same stage`);
    return out;
  };

  // bg (ci 57)
  ev('bg', ['12', '2']);
  assert.deepEqual(s.bg, { mapId: 12, overlayMode: 2 }, 'bg folds mapId + overlayMode');
  ev('bg', ['', '0']);
  assert.deepEqual(s.bg, { mapId: null, overlayMode: 0 }, 'empty bg id folds to null');

  // characters: in / motion / Y / shake / costume / out
  ev('bg', ['12', '1']);
  ev('charIn', ['5', '1', '2', '3']);
  assert.deepEqual(s.chars, [{
    charId: 5, slot: 1, flag: 2, motion: 3, y: 0, shake: null, costume: null,
  }], 'charIn enters with slot/flag/motion');
  ev('charMotion', ['5', '7', '8']);
  assert.deepEqual([s.chars[0].flag, s.chars[0].motion], [7, 8], 'charMotion updates flag/motion');
  ev('charY', ['5', '-20']);
  assert.equal(s.chars[0].y, -20, 'charY sets y');
  ev('charShake', ['5', '1', '2']);
  assert.deepEqual(s.chars[0].shake, ['1', '2'], 'charShake stores args past the id');
  ev('costume', ['5', '3', '4']);
  assert.deepEqual(s.costumes[5], { head: 3, body: 4 }, 'costume records head/body');
  assert.deepEqual(s.chars[0].costume, { head: 3, body: 4 }, 'costume also lands on the live char');
  ev('costumeReturn', ['5']);
  assert.equal(s.costumes[5], undefined, 'costumeReturn deletes the stored costume');
  assert.equal(s.chars[0].costume, null, 'costumeReturn clears the live costume');
  ev('costumeForce', ['5', '9', '10']);
  assert.deepEqual(s.costumes[5], { head: 9, body: 10 }, 'costumeForce folds like costume');
  ev('charIn', ['6', '0', '0', '1']);
  assert.equal(s.chars.length, 2, 'second charIn appends');
  assert.equal(s.chars[1].costume, null, 'the new char inherits no stored costume');
  ev('charOut', ['5']);
  assert.deepEqual(s.chars.map((c) => c.charId), [6], 'charOut removes only its char');
  ev('charIn', ['5', '2', '1', '0']);
  assert.deepEqual(s.chars[1].costume, { head: 9, body: 10 }, 're-entry inherits the stored costume');
  ev('charAllOut');
  assert.deepEqual(s.chars, [], 'charAllOut clears the stage');

  // print settings + talk/mono/textOff
  ev('printSetting', ['40']);
  assert.equal(s.printSetting.size, 40, 'printSetting sets size');
  ev('printAlign', ['2']);
  assert.equal(s.printSetting.align, 2, 'printAlign sets align');
  ev('talk', ['5', 'voice-1', 'hello']);
  assert.deepEqual(s.talk, {
    charId: 5, voice: 'voice-1', text: 'hello', align: 2, size: 40,
  }, 'talk snapshots the live print settings');
  assert.equal(s.mono, null, 'talk clears mono');
  ev('monoFade', ['mono-text', 'x']);
  assert.deepEqual(s.mono, { kind: 'order', text: 'mono-text', args: ['x'] }, 'monoFade folds as order mono');
  assert.equal(s.talk, null, 'mono clears talk');
  ev('talk', ['6', 'voice-2', 'again']);
  assert.equal(s.mono, null, 'a fresh talk clears mono again');
  ev('monoFadeOnce', ['once-text', 'a', 'b']);
  assert.deepEqual(s.mono, { kind: 'monoFadeOnce', text: 'once-text', args: ['a', 'b'] }, 'monoFadeOnce folds with its tail args');
  ev('textOff');
  assert.equal(s.talk, null, 'textOff clears talk');
  assert.equal(s.mono, null, 'textOff clears mono');

  // fades (rgb bytes mask to 0..255; in keeps the colour, alpha 0)
  ev('fadeOut', ['300', '10', '20', '0']);
  assert.deepEqual(s.fade, { kind: 'out', r: 44, g: 10, b: 20, alpha: 1 }, 'fadeOut masks channels and sets alpha 1');
  ev('fadeAllOut', ['1', '2', '3']);
  assert.deepEqual(s.fade, { kind: 'out', r: 1, g: 2, b: 3, alpha: 1 }, 'fadeAllOut folds like fadeOut');
  ev('fadeIn');
  assert.deepEqual(s.fade, { kind: 'in', r: 1, g: 2, b: 3, alpha: 0 }, 'fadeIn keeps colour, alpha 0');
  ev('fadeAllIn');
  assert.deepEqual(s.fade, { kind: 'in', r: 1, g: 2, b: 3, alpha: 0 }, 'fadeAllIn folds like fadeIn');

  // cover
  ev('coverOn', ['7', '1']);
  assert.deepEqual(s.cover, { active: true, id: 7, arg: 1 }, 'coverOn activates with id/arg');
  ev('coverOff', ['7', '0']);
  assert.deepEqual(s.cover, { active: false, id: 7, arg: 0 }, 'coverOff deactivates');

  // camera: relative, accel, free, zoom, center, shake, focus
  ev('camMove', ['10', '5']);
  assert.deepEqual([s.camera.x, s.camera.y], [10, 5], 'camMove offsets');
  ev('camMoveAccel', ['1', '2']);
  assert.deepEqual([s.camera.x, s.camera.y], [11, 7], 'camMoveAccel offsets like camMove');
  ev('camMoveFree', ['100', '50']);
  assert.deepEqual([s.camera.x, s.camera.y], [100, 50], 'camMoveFree sets absolute');
  ev('camZoom', ['150']);
  assert.equal(s.camera.zoom, 150, 'camZoom sets zoom');
  ev('camCenter');
  assert.deepEqual([s.camera.x, s.camera.y, s.camera.zoom], [0, 0, 100], 'camCenter resets pan + zoom');
  ev('camShake', ['1', '9']);
  assert.deepEqual([s.camera.shake, s.camera.shakeMag], [true, 9], 'camShake sets shake + magnitude');
  ev('camFocusOn', ['a', 'b']);
  assert.deepEqual(s.camera.focus, { args: ['a', 'b'] }, 'camFocusOn stores its args');
  ev('camFocusOff');
  assert.equal(s.camera.focus, null, 'camFocusOff clears focus');

  // shock drives fx.shock and the camera shake together
  ev('shockOn', ['0', '0', '12']);
  assert.equal(s.fx.shock, true, 'shockOn sets fx.shock');
  assert.deepEqual([s.camera.shake, s.camera.shakeMag], [true, 12], 'shockOn shakes the camera at args[2]');
  ev('shockOff');
  assert.equal(s.fx.shock, false, 'shockOff clears fx.shock');
  assert.deepEqual([s.camera.shake, s.camera.shakeMag], [false, 0], 'shockOff stills the camera');

  // boolean screen FX: nonzero arg sets, zero clears
  for (const t of ['gray', 'negative', 'blur', 'flashback', 'frame', 'focuslines', 'scrollline']) {
    ev(t, ['1']);
    assert.equal(s.fx[t], true, `${t} on`);
    ev(t, ['2']);
    assert.equal(s.fx[t], true, `${t} any nonzero stays on`);
    ev(t, ['0']);
    assert.equal(s.fx[t], false, `${t} off at zero`);
  }

  // blending + sprite FX lifecycle
  ev('blendOn', ['1', '2', '3']);
  assert.deepEqual(s.fx.blend, { args: ['1', '2', '3'] }, 'blendOn stores its args');
  ev('blendOff');
  assert.equal(s.fx.blend, null, 'blendOff clears blend');
  ev('fxPlay', ['fx1', 'a']);
  ev('fxPlay', ['fx2', 'b']);
  assert.deepEqual(s.fx.activeEffects, [
    { t: 'fxPlay', args: ['fx1', 'a'] },
    { t: 'fxPlay', args: ['fx2', 'b'] },
  ], 'fxPlay appends active effects');
  ev('fxMotion', ['fx1', 'z']);
  assert.deepEqual(s.fx.activeEffects[0].args, ['fx1', 'z'], 'fxMotion rewrites the matching effect');
  assert.deepEqual(s.fx.activeEffects[1].args, ['fx2', 'b'], 'fxMotion leaves the other effect alone');
  ev('fxDel', ['fx1']);
  assert.deepEqual(s.fx.activeEffects, [{ t: 'fxPlay', args: ['fx2', 'b'] }], 'fxDel removes the matching effect');
  ev('fxDel', ['fx2']);
  assert.deepEqual(s.fx.activeEffects, [], 'fxDel empties the effect list');
});

test('wave4 theater-play printAdvance: preserves the current talk text (unit fold and player tap)', () => {
  const s = createRoP6TheaterPlayStage();
  applyRoP6TheaterPlayEvent(s, { t: 'talk', ci: 3, args: ['5', 'v', 'keep me'], ri: 0 });
  const before = { ...s.talk };
  applyRoP6TheaterPlayEvent(s, { t: 'printAdvance', ci: 3, args: [], ri: 0 });
  assert.deepEqual(s.talk, before, 'printAdvance never clears talk when paused/stepped');
  applyRoP6TheaterPlayEvent(s, { t: 'bgm', ci: 14, args: ['1'], ri: 0 });
  assert.deepEqual(s.talk, before, 'sound/no-stage events are also talk-preserving no-ops');

  const row = (ci, params, ri) => ({ ci, ri, params, tag: String(ci) });
  const p = createRoP6TheaterPlay([row(3, ['5', 'v', 'player line'], 0), row(57, ['12', '0'], 1)]);
  p.step();
  assert.equal(p.stage.talk.text, 'player line', 'player stopped on the line');
  const adv = p.tap();
  assert.deepEqual(adv.map((e) => e.t), ['printAdvance'], 'tap releases with printAdvance');
  assert.equal(p.stage.talk.text, 'player line', 'the tapped line still shows before the next step');
});

const playRow = (ci, params, ri) => ({ ci, ri, params, tag: String(ci) });
const talkRow = (text, ri) => playRow(3, ['5', 'v', text], ri);

test('wave4 theater-play player: setPaused/togglePause gate stepping; prev/next walk stopHistory; restart resets pc/wait/done/stage/stopHistory', () => {
  const scripts = [
    playRow(57, ['12', '0'], 0),
    talkRow('one', 1),
    playRow(57, ['13', '0'], 2),
    talkRow('two', 3),
    playRow(57, ['14', '0'], 4),
    talkRow('three', 5),
  ];

  // pause gating
  const p = createRoP6TheaterPlay(scripts);
  assert.equal(p.paused, false, 'starts unpaused');
  p.step();
  assert.equal(p.pc, 2, 'stepped bg + first talk');
  assert.equal(p.stage.talk.text, 'one');
  assert.deepEqual(p.stopHistory, [2], 'first print stop recorded');
  assert.equal(p.setPaused(true), true, 'setPaused(true) reports paused');
  assert.equal(p.paused, true);
  assert.deepEqual(p.step(), [], 'paused step emits nothing');
  assert.equal(p.pc, 2, 'paused step does not advance pc');
  assert.equal(p.stage.talk.text, 'one', 'paused step keeps the stage');
  assert.equal(p.togglePause(), false, 'togglePause resumes');
  assert.deepEqual(p.step(), [], 'a print wait still blocks stepping after resume');
  assert.equal(p.togglePause(), true, 'togglePause pauses again');
  p.setPaused(false);
  p.tap();
  p.step();
  assert.equal(p.stage.talk.text, 'two', 'resumed tap+step reaches the second line');
  assert.deepEqual(p.stopHistory, [2, 4], 'second print stop recorded');

  // prev/next navigation between print stops
  p.prev();
  assert.equal(p.stage.talk.text, 'one', 'prev returns to the first line');
  assert.equal(p.pc, 2, 'prev lands on the first stop pc');
  assert.deepEqual(p.stopHistory, [2], 'prev truncates the history to the landed stop');
  assert.equal(p.waiting?.kind, 'print', 'prev lands stopped on print');
  p.next();
  assert.equal(p.stage.talk.text, 'two', 'next walks forward to the second line');
  assert.deepEqual(p.stopHistory, [2, 4], 'next re-records the forward stop');
  p.next();
  assert.equal(p.stage.talk.text, 'three', 'next reaches the third line');
  assert.deepEqual(p.stopHistory, [2, 4, 6]);
  p.prev();
  assert.equal(p.stage.talk.text, 'two', 'prev from the third stop returns to the second');
  assert.equal(p.pc, 4);

  // restart: fresh pc/wait/done/stage/stopHistory (re-stepped to the first stop)
  p.setPaused(true);
  const restarted = p.restart();
  assert.ok(Array.isArray(restarted), 'restart returns the re-step events');
  assert.equal(p.paused, false, 'restart clears the pause');
  assert.equal(p.finished, false, 'restart clears done');
  assert.equal(p.pc, 2, 'restart re-steps to the first stop pc');
  assert.equal(p.waiting?.kind, 'print', 'restart re-arms the first print wait');
  assert.deepEqual(p.stopHistory, [2], 'restart rebuilds stopHistory from scratch');
  assert.equal(p.stage.talk.text, 'one', 'restart rebuilds the stage from the top');
  assert.equal(p.stage.bg.mapId, 12, 'restart stage carries only the first bg');

  // run to done, then restart revives the player
  p.tap(); p.step(); p.tap(); p.step(); p.tap(); p.step();
  assert.equal(p.finished, true, 'player finishes after the last line');
  assert.equal(p.waiting, null, 'no wait remains when done');
  p.restart();
  assert.equal(p.finished, false, 'restart after done clears finished');
  assert.equal(p.stage.talk.text, 'one', 'restart after done replays from the top');

  // prev() at the first stop restarts to that same stop; next() skips a ticks wait
  const p2 = createRoP6TheaterPlay(scripts);
  p2.step();
  p2.prev();
  assert.equal(p2.stage.talk.text, 'one', 'prev at the first stop stays on the first line');
  assert.deepEqual(p2.stopHistory, [2]);

  const p3 = createRoP6TheaterPlay([playRow(21, ['30'], 0), talkRow('after delay', 1)]);
  p3.step();
  assert.equal(p3.waiting?.kind, 'ticks', 'Delay arms a ticks wait');
  assert.equal(p3.stage.talk, null, 'no talk yet behind the delay');
  p3.next();
  assert.equal(p3.stage.talk.text, 'after delay', 'next() skips the ticks wait');
  assert.equal(p3.waiting?.kind, 'print');
});

test('wave4 rop6StepTheaterPlayTick: respects player.paused and waiting.kind !== ticks (fake + real players)', () => {
  const batches = [];
  const onEvents = (evs) => batches.push(evs);
  const screenFor = (player, scr = 'play') => ({
    state: { screen: scr, playing: { player } },
    tap() { return { events: [{ t: 'textOff', args: [] }] }; },
  });
  const fakePlayer = ({ paused = false, waiting = null, finishOnStep = false } = {}) => ({
    paused,
    waiting,
    finished: false,
    steps: 0,
    step() {
      this.steps += 1;
      if (finishOnStep) this.finished = true;
      return [{ t: 'bg', args: ['1', '0'] }];
    },
  });

  let player = fakePlayer({ paused: true, waiting: { kind: 'ticks', n: 3 } });
  batches.length = 0;
  rop6StepTheaterPlayTick(screenFor(player), onEvents);
  assert.equal(player.steps, 0, 'paused=true never steps even on a ticks wait');
  assert.equal(batches.length, 0, 'paused tick forwards nothing');

  player = fakePlayer({ waiting: { kind: 'print' } });
  rop6StepTheaterPlayTick(screenFor(player), onEvents);
  assert.equal(player.steps, 0, 'a print wait is not tick-stepped');

  player = fakePlayer({ waiting: null });
  rop6StepTheaterPlayTick(screenFor(player), onEvents);
  assert.equal(player.steps, 0, 'no wait is not tick-stepped');

  player = fakePlayer({ waiting: { kind: 'ticks', n: 2 } });
  rop6StepTheaterPlayTick(screenFor(player, 43), onEvents);
  assert.equal(player.steps, 0, 'a non-play screen never steps');

  player = fakePlayer({ waiting: { kind: 'ticks', n: 2 }, finishOnStep: true });
  batches.length = 0;
  rop6StepTheaterPlayTick(screenFor(player), onEvents);
  assert.equal(player.steps, 1, 'an unpaused ticks wait steps exactly once');
  assert.deepEqual(batches.map((b) => b.map((e) => e.t)), [['bg'], ['textOff']],
    'step events forward, then the finished tap events forward');

  // real player: Delay(2) counts down through the host tick only
  const real = createRoP6TheaterPlay([playRow(21, ['2'], 0), talkRow('tick line', 1)]);
  real.step();
  assert.equal(real.waiting?.kind, 'ticks');
  assert.equal(real.waiting.n, 2, 'Delay(2) arms two ticks');
  const got = [];
  const screen = { state: { screen: 'play', playing: { player: real } }, tap: () => ({ events: [] }) };
  rop6StepTheaterPlayTick(screen, (evs) => got.push(...evs));
  assert.equal(real.waiting.n, 1, 'first host tick burns one countdown tick');
  assert.equal(got.length, 0, 'a burning tick emits nothing');
  rop6StepTheaterPlayTick(screen, (evs) => got.push(...evs));
  assert.equal(real.stage.talk.text, 'tick line', 'the countdown expiry steps into the talk');
  assert.deepEqual(got.map((e) => e.t), ['talk'], 'the talk event forwards on expiry');
  const pcAtPrint = real.pc;
  rop6StepTheaterPlayTick(screen, (evs) => got.push(...evs));
  assert.equal(real.pc, pcAtPrint, 'the print wait is left alone by host ticks');

  const pausedReal = createRoP6TheaterPlay([playRow(21, ['5'], 0), talkRow('never', 1)]);
  pausedReal.step();
  pausedReal.setPaused(true);
  rop6StepTheaterPlayTick({ state: { screen: 'play', playing: { player: pausedReal } } }, () => {
    throw new Error('paused player must forward nothing');
  });
  assert.equal(pausedReal.waiting.n, 5, 'paused real player keeps its full countdown');
  assert.equal(pausedReal.stage.talk, null, 'paused real player never reaches the talk');
});

/* ------------------------------------------------------------------ */
/* 2. render/theater-paint + ui-art-host                               */
/* ------------------------------------------------------------------ */

test('wave4 play-stage resolution: resolveRoP6TheaterPlayStage resolves BG/char/talk/mono names and thumbs from paramLists; spoiler text clamps 0..6', () => {
  const paramLists = new Map([
    [20, [
      { value: 5, text: '형사', imgSet: 111, imgIdx: 2 },
      { value: 6, text: '목격자', imgSet: -1, imgIdx: -1 },
    ]],
    [40, [{ value: 12, text: '숙소', imgSet: 222, imgIdx: 3 }]],
  ]);
  const S = { paramLists };

  const resolved = resolveRoP6TheaterPlayStage(S, {
    bg: { mapId: 12, overlayMode: 2 },
    chars: [
      { charId: 5, slot: 1, flag: 2, motion: 3 },
      { charId: 6, slot: 2, flag: 0, motion: 0 },
      { charId: 99, slot: 3, flag: 0, motion: 0 },
    ],
    talk: { charId: 5, text: 'hi' },
    mono: null,
  });
  assert.equal(resolved.bg.name, '숙소', 'BG name resolves from list 40');
  assert.deepEqual(resolved.bg.thumb, [222, 3], 'BG thumb resolves from list 40');
  assert.equal(resolved.bg.overlaySet, 466, 'overlayMode 2 resolves overlay set 466');
  assert.equal(resolved.chars[0].name, '형사', 'char name resolves from list 20');
  assert.deepEqual(resolved.chars[0].thumb, [111, 2], 'char thumb resolves from list 20');
  assert.equal(resolved.chars[1].name, '목격자', 'second char name resolves');
  assert.equal(resolved.chars[1].thumb, null, 'a -1 thumb stays null');
  assert.equal(resolved.chars[2].name, '', 'an unknown char resolves to an empty name');
  assert.equal(resolved.chars[2].thumb, null, 'an unknown char has no thumb');
  assert.equal(resolved.talk.speakerName, '형사', 'talk speaker resolves from list 20');

  const monoResolved = resolveRoP6TheaterPlayStage(S, {
    bg: { mapId: 77, overlayMode: 9 },
    chars: [],
    talk: null,
    mono: { charId: 6, text: 'mono line' },
  });
  assert.equal(monoResolved.mono.speakerName, '목격자', 'mono speaker resolves from list 20');
  assert.equal(monoResolved.bg.name, '', 'an unknown BG resolves to an empty name');
  assert.equal(monoResolved.bg.thumb, null, 'an unknown BG has no thumb');
  assert.equal(monoResolved.bg.overlaySet, 0, 'overlayMode 9 carries no overlay set');

  for (const [mode, set] of [[0, 465], [1, 465], [3, 467]]) {
    const r = resolveRoP6TheaterPlayStage(S, { bg: { mapId: 12, overlayMode: mode }, chars: [], talk: null });
    assert.equal(r.bg.overlaySet, set, `overlayMode ${mode} -> set ${set}`);
  }

  // plain-object paramLists (listId keys) resolve through the same lane
  const plain = resolveRoP6TheaterPlayStage(
    { paramLists: { 20: [{ value: 5, text: '형사', imgSet: 111, imgIdx: 2 }], 40: [] } },
    { bg: { mapId: 1, overlayMode: 0 }, chars: [{ charId: 5 }], talk: { charId: 5, text: 'x' } },
  );
  assert.equal(plain.chars[0].name, '형사', 'plain-object paramLists resolve chars');
  assert.equal(plain.talk.speakerName, '형사', 'plain-object paramLists resolve the speaker');

  assert.deepEqual(resolveRoP6TheaterPlayStage(S, null), { bg: null, chars: [], talk: null },
    'a missing stage resolves to the empty shell');

  const spoilerS = {
    strings: new Map(ROP6_THEATER_SPOILER_KEYS.map((k, i) => [k, `SP${i}`])),
  };
  assert.equal(ROP6_THEATER_SPOILER_KEYS.length, 7, 'seven spoiler keys');
  for (let sp = 0; sp < 7; sp += 1) {
    assert.equal(rop6TheaterSpoilerText(spoilerS, sp), `SP${sp}`, `spoiler level ${sp} localizes`);
  }
  assert.equal(rop6TheaterSpoilerText(spoilerS, -5), 'SP0', 'spoiler clamps below 0');
  assert.equal(rop6TheaterSpoilerText(spoilerS, 99), 'SP6', 'spoiler clamps above 6');
  assert.equal(rop6TheaterSpoilerText(spoilerS, 'x'), 'SP0', 'a non-numeric spoiler falls back to level 0');
  assert.equal(rop6TheaterSpoilerText({}, 0), '에피소드1', 'level 0 fallback label');
  assert.equal(rop6TheaterSpoilerText({}, 6), '전체 및 전작', 'level 6 fallback label');
});

function playStateFixture(paused = false) {
  const stage = createRoP6TheaterPlayStage();
  applyRoP6TheaterPlayEvent(stage, { t: 'bg', ci: 57, args: ['12', '2'], ri: 0 });
  applyRoP6TheaterPlayEvent(stage, { t: 'charIn', ci: 23, args: ['5', '1', '2', '3'], ri: 1 });
  applyRoP6TheaterPlayEvent(stage, { t: 'talk', ci: 3, args: ['5', 'v', 'hi'], ri: 2 });
  const paramLists = new Map([
    [20, [{ value: 5, text: '형사', imgSet: 111, imgIdx: 2 }]],
    [40, [{ value: 12, text: '숙소', imgSet: 222, imgIdx: 3 }]],
  ]);
  return {
    screen: 'play',
    strings: new Map(),
    paramLists,
    stories: [{ idx: 7, title: '연극 제목' }],
    selStory: 7,
    playing: { at: 1, scenes: [{}, {}], storyIdx: 7, player: { paused, stage } },
  };
}

test('wave4 play plan: screen play emits playStage + prev/pause/next/close playControls with the dynamic pause label', () => {
  const S = playStateFixture(false);
  const ops = planRoP6TheaterScreen(S, new Map());
  assert.equal(ops[0].op, 'playStage', 'the live stage paints first');
  assert.equal(ops[0].stage.bg.name, '숙소', 'playStage BG resolved');
  assert.equal(ops[0].stage.chars[0].name, '형사', 'playStage char resolved');
  assert.equal(ops[0].stage.talk.speakerName, '형사', 'playStage speaker resolved');

  const controls = ops.filter((o) => o.op === 'playControl');
  assert.deepEqual(controls.map((o) => o.id), ['prev', 'pause', 'next', 'close'],
    'four transport controls in canonical order');
  for (const c of controls) {
    assert.deepEqual(c.rect, { ...ROP6_THEATER_PLAY_CONTROLS[c.id] }, `control ${c.id} sits on its canonical rect`);
  }
  assert.equal(controls.find((c) => c.id === 'pause').label, '일시정지', 'unpaused pause control reads 일시정지');
  assert.equal(controls.find((c) => c.id === 'prev').label, '이전');
  assert.equal(controls.find((c) => c.id === 'next').label, '다음');
  assert.equal(controls.find((c) => c.id === 'close').label, '닫기');
  assert.ok(ops.some((o) => o.op === 'text' && o.text === '2/2'), 'scene counter 2/2');
  assert.ok(ops.some((o) => o.op === 'text' && o.text === '연극 제목'), 'story title header');

  const pausedOps = planRoP6TheaterScreen(playStateFixture(true), new Map());
  const pausedControls = pausedOps.filter((o) => o.op === 'playControl');
  assert.deepEqual(pausedControls.map((o) => o.id), ['prev', 'pause', 'next', 'close'], 'paused plan keeps the same controls');
  assert.equal(pausedControls.find((c) => c.id === 'pause').label, '재생', 'paused pause control reads 재생');
});

test('wave4 play paint: rop6PaintTheaterArt calls host.paintTheaterField and host.paintTheaterPortraits on screen play', () => {
  const { tm } = mountUi();
  const S = playStateFixture(false);
  const ops = planRoP6TheaterScreen(S, new Map());
  const host = fakeHost(tm);
  const ink = rop6PaintTheaterArt(host, { state: S, ops, tick: 5 });
  assert.ok(ink > 0, 'play paint produces ink');
  assert.equal(host.fieldCalls.length, 1, 'the field painter is called once');
  assert.equal(host.fieldCalls[0].mapId, 12, 'the field painter receives the BG mapId');
  assert.equal(host.fieldCalls[0].tick, 5, 'the field painter receives the tick');
  assert.equal(host.fieldCalls[0].camera.zoom, 100, 'the field painter receives the stage camera');
  assert.equal(host.portraitCalls.length, 1, 'the portrait painter is called once');
  assert.equal(host.portraitCalls[0].tick, 5, 'the portrait painter receives the tick');
  assert.equal(host.portraitCalls[0].chars.length, 1, 'the portrait painter receives the stage chars');
  assert.equal(host.portraitCalls[0].chars[0].charId, 5);
  assert.ok(host.texts.some((t) => t.includes('일시정지')), 'the pause caption paints');
  assert.ok(host.texts.includes('hi'), 'the talk text paints');
  assert.ok(host.texts.includes('형사'), 'the speaker name paints');

  const pausedHost = fakeHost(tm);
  rop6PaintTheaterArt(pausedHost, {
    state: playStateFixture(true),
    ops: planRoP6TheaterScreen(playStateFixture(true), new Map()),
    tick: 6,
  });
  assert.ok(pausedHost.texts.some((t) => t.includes('재생')), 'the paused caption paints 재생');
  assert.ok(!pausedHost.texts.some((t) => t.includes('일시정지')), '일시정지 never paints while paused');

  // without the host hooks the painter degrades cleanly (fallback lane)
  const bareHost = fakeHost(tm, { paintTheaterField: undefined, paintTheaterPortraits: undefined });
  const bareInk = rop6PaintTheaterArt(bareHost, { state: S, ops, tick: 7 });
  assert.ok(bareInk > 0, 'hookless hosts still paint the play screen');
});

test('wave4 form49 header: m_pnlNoticeTextArea becomes {op:header, text} with NO extra text op; ops stay [row..., header, scrollbar] and the painter draws the notice', () => {
  const { tm } = mountUi();
  toForm48(tm);
  tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 1);
  assert.equal(tm.state.screen, 49, 'landed on SceneListEdit (49)');
  // a deep unattached list so the VSBar1 thumb exists (scrollbar op last)
  tm.state.unattached = Array.from({ length: 9 }, (_, i) => ({ idx: 100 + i, title: `미연결 씬 ${i}` }));
  tm.tick();
  tm.touchRect('m_pnlItemList');

  const strings = new Map(tm.state.strings);
  strings.set('add_scene_in_story_menu_noitce', 'NOTICE49');
  strings.set('add_scene_in_story_menu_notice', 'NOTICE49');
  tm.state.strings = strings;

  const geom = roP6TheaterListGeom(tm.mounted.get(49), 49);
  assert.ok(geom, 'Form 49 list geometry resolves');
  assert.equal(geom.header, 'm_pnlNoticeTextArea', 'the Form 49 header real is the notice textarea');

  const direct = planRoP6TheaterListRows(tm.state.list, geom, {
    strings, m: tm.mounted.get(49), selected: tm.state.linkSel,
  });
  const screenOps = planRoP6TheaterScreen(tm.state, tm.mounted);
  for (const [label, ops] of [['direct', direct], ['screen', screenOps]]) {
    const headerOp = ops.find((o) => o.op === 'header');
    assert.ok(headerOp, `${label}: a header op exists`);
    assert.equal(headerOp.name, 'm_pnlNoticeTextArea', `${label}: header names the notice textarea`);
    assert.equal(headerOp.text, 'NOTICE49', `${label}: header carries the localized notice text`);
    assert.ok(headerOp.full && headerOp.rect && headerOp.rect.w > 0, `${label}: header keeps its geometry`);
    assert.ok(!ops.some((o) => o.op === 'text'), `${label}: no extra text op rides beside the header`);
    const names = ops.map((o) => o.op);
    assert.equal(names.at(-1), 'scrollbar', `${label}: scrollbar closes the op list`);
    assert.equal(names.at(-2), 'header', `${label}: header sits just before the scrollbar`);
    assert.ok(names.slice(0, -2).every((n) => n === 'row'), `${label}: only row ops precede the header`);
    assert.ok(names.slice(0, -2).length >= 1, `${label}: at least one scene row planned`);
  }

  const painted = paintState(tm, tm.state);
  assert.ok(painted.host.texts.includes('NOTICE49'), 'the painter draws the localized Form 49 notice');
});

test('wave4 edit chrome + form46 pager: edit mode includes Copy/Move10 chrome on 43/44/48/54; Form 46 plans its pager sprites', () => {
  for (const id of [43, 44, 48, 54]) {
    const names = theaterChromeNames({ screen: id, editMode: true });
    for (const btn of ['m_sgBottomBar_Edit_CopyBtn', 'm_sgBottomBar_Edit_Move10UpBtn', 'm_sgBottomBar_Edit_Move10DownBtn']) {
      assert.ok(names.includes(btn), `form ${id} edit chrome includes ${btn}`);
    }
    const normal = theaterChromeNames({ screen: id, editMode: false });
    assert.ok(!normal.includes('m_sgBottomBar_Edit_CopyBtn'), `form ${id} normal chrome omits the edit CopyBtn`);
  }

  const { tm } = mountUi();
  tm.enter();
  const ops46 = planRoP6TheaterScreen({ screen: 46, strings: tm.state.strings, board: [] }, tm.mounted);
  const spriteNames = ops46.filter((o) => o.op === 'sprite').map((o) => o.name);
  for (const name of ['m_sgPageSelBG', 'm_sgPageBtn_First', 'm_sgPageBtn_Prev', 'm_sgPageBtn_Next', 'm_sgPageBtn_Last']) {
    assert.ok(spriteNames.includes(name), `form 46 pager chrome plans ${name}`);
  }
  assert.ok(ops46.some((o) => o.op === 'text' && o.text === '1 / 1'), 'form 46 pager info defaults to 1 / 1');
});

test('wave4 popups 50/51/52 paint: Form 50 live value, Form 51 all spoiler levels + %d notice, Form 52 declare reasons/notice', () => {
  const { tm } = mountUi();
  tm.enter();

  // Form 50: the live popup value paints (and the empty state keeps its placeholder)
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  assert.equal(tm.state.popup?.form, 50);
  tm.state.popup.value = 'live-value-50';
  const ops50 = planRoP6TheaterPopup50(tm.mounted.get(50), tm.state.popup.mode, tm.state);
  assert.ok(ops50.some((o) => o.op === 'text' && o.text === 'live-value-50'), 'Form 50 plans the live value');
  const painted50 = paintState(tm, tm.state);
  assert.ok(painted50.host.texts.includes('live-value-50'), 'Form 50 paints the live value');
  tm.state.popup.value = '';
  const ops50Empty = planRoP6TheaterPopup50(tm.mounted.get(50), tm.state.popup.mode, tm.state);
  assert.ok(ops50Empty.some((o) => o.op === 'text' && o.text === '터치하여 입력...'), 'empty Form 50 keeps the touch placeholder');
  tm.state.popup = null;

  // Form 51: every spoiler level + the localized %d-formatted notice
  const strings51 = new Map(ROP6_THEATER_SPOILER_KEYS.map((k, i) => [k, `SP51-${i}`]));
  strings51.set('story_upload_popup_notice', '제목 %d자 설명 %d자');
  strings51.set('string_len_upload_story_name', '16');
  strings51.set('string_len_upload_story_notice', '50');
  for (let sp = 0; sp < 7; sp += 1) {
    const S51 = {
      screen: 51, strings: strings51,
      upload: { sp, st: '제목', ss: '설명', ev: 0 },
      popup: { form: 51, mode: 'upload' },
    };
    const ops = planRoP6TheaterScreen(S51, tm.mounted);
    assert.ok(ops.some((o) => o.op === 'text' && o.text === `SP51-${sp}`), `Form 51 paints spoiler level ${sp}`);
    const notice = ops.find((o) => o.op === 'text' && o.text.includes('16자'));
    assert.ok(notice, `Form 51 notice paints at level ${sp}`);
    assert.equal(notice.text, '제목 16자 설명 50자', 'the %d placeholders format to the localized lengths');
    assert.ok(!ops.some((o) => o.op === 'text' && o.text.includes('%d')), 'no raw %d survives the notice');
  }
  const painted51 = paintState(tm, {
    screen: 51, strings: strings51,
    upload: { sp: 3, st: '제목', ss: '설명', ev: 0 },
    popup: { form: 51, mode: 'upload' },
  });
  assert.ok(painted51.host.texts.includes('SP51-3'), 'Form 51 spoiler paints through the host painter');
  assert.ok(painted51.host.texts.includes('제목 16자 설명 50자'), 'Form 51 notice paints through the host painter');

  // Form 52: localized declare reasons + notice + title
  const strings52 = new Map();
  strings52.set('board_menu_warning_title', '신고52제목');
  strings52.set('declare_popup_notice', '사유를 고르세요52');
  for (let i = 0; i < 5; i += 1) strings52.set(`declare_reason_${i}`, `REASON52-${i}`);
  const S52 = {
    screen: 52, strings: strings52, declareReason: 2,
    boardItem: { date: '2026-12-15' },
    popup: { form: 52, mode: 'declare' },
  };
  const ops52 = planRoP6TheaterScreen(S52, tm.mounted);
  const texts52 = ops52.filter((o) => o.op === 'text').map((o) => o.text);
  assert.ok(texts52.includes('신고52제목'), 'Form 52 title localizes');
  assert.ok(texts52.includes('사유를 고르세요52'), 'Form 52 notice localizes');
  for (let i = 0; i < 5; i += 1) {
    assert.ok(texts52.includes(`REASON52-${i}`), `Form 52 reason ${i} localizes`);
  }
  const selectedBg = ops52.find((o) => o.op === 'sprite' && o.name === 'm_sgReasonAreaBG2');
  assert.ok(selectedBg?.selected, 'the chosen declare reason BG is marked selected');
  const painted52 = paintState(tm, S52);
  for (const t of ['사유를 고르세요52', 'REASON52-0', 'REASON52-4']) {
    assert.ok(painted52.host.texts.includes(t), `Form 52 paints ${t}`);
  }
});

test('wave4 form54 talk row: a PrintText row carries thumb portrait info from paramLists list 20', () => {
  const { tm } = mountUi();
  toForm48(tm);
  tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 1);
  assert.equal(tm.state.screen, 49);
  tapRow(tm, 'm_pnlSceneItem_Touch_SelectBtn', 1);
  tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn');
  assert.equal(tm.state.screen, 48, 'link confirmed back on 48');
  tapRow(tm, 'm_pnlSceneItem_Touch_EditBtn', 1);
  assert.equal(tm.state.screen, 54, 'landed on SceneEditer (54)');

  tm.state.scripts = [
    { script_idx: 0, ci: 57, cmd_idx: 57, cmd_tag: 'SetBackground', param: ['12', '0'] },
    { script_idx: 1, ci: 3, cmd_idx: 3, cmd_tag: 'PrintText', param: ['5', 'v', 'hello talk'] },
    { script_idx: 2, ci: 29, cmd_idx: 29, cmd_tag: 'ScreenFadeOut', param: ['0', '0', '0', '0'] },
  ];
  tm.state.paramLists = new Map([
    [20, [
      { value: 5, text: '형사', imgSet: 777, imgIdx: 9 },
      { value: 6, text: '다른 인물', imgSet: 1, imgIdx: 1 },
    ]],
  ]);
  tm.tick();
  tm.touchRect('m_pnlItemList');

  const ops = planRoP6TheaterScreen(tm.state, tm.mounted);
  const talkRow = ops.find((o) => o.op === 'row' && o.kind === 'talk');
  assert.ok(talkRow, 'the PrintText script plans as a talk row');
  assert.deepEqual(talkRow.thumb, { set: 777, img: 9 }, 'talk row thumb resolves the speaker portrait');
  assert.ok(talkRow.thumbRect && talkRow.thumbRect.w > 0 && talkRow.thumbRect.h > 0,
    'talk row carries the thumbnail rect');
  const fadeRow = ops.find((o) => o.op === 'row' && o.kind === 'script');
  assert.ok(fadeRow, 'the fade script plans as a script row');
  assert.equal(fadeRow.thumb, undefined, 'non-talk rows carry no portrait thumb');
});

/* ------------------------------------------------------------------ */
/* 3. ui/theater + host/theater + hub-menus + play-overlay             */
/* ------------------------------------------------------------------ */

test('wave4 enter(): populates S.keys from the status userInfo point and S.paramLists from the mounted tables', () => {
  const { tm, tables } = mountUi(4242);
  const body = tm.enter();
  assert.equal(typeof body, 'string', 'enter returns the raw status body');
  assert.equal(tm.state.screen, 43, 'enter lands on the story menu');
  assert.equal(tm.state.keys, 4242, 'S.keys mirrors the status result_point');
  assert.ok(tm.state.paramLists instanceof Map, 'paramLists build as a Map when tables are mounted');

  const expected = buildRoP6TheaterParamLists(tables, ROP6_THEATER_GATE_OPEN);
  for (const id of [20, 40]) {
    const list = tm.state.paramLists.get(id);
    assert.ok(Array.isArray(list), `param list ${id} exists`);
    assert.ok(list.length > 0, `param list ${id} is populated`);
    assert.equal(list.length, expected.get(id).length, `param list ${id} matches the tables build`);
    assert.ok('text' in list[0] && 'value' in list[0], `param list ${id} entries carry text/value`);
  }
  assert.ok(tm.state.strings instanceof Map && tm.state.strings.size > 0, 'localized strings ride along');
});

test('wave4 form45 import + theater export: the import tap sets the download tab and returns theater-import-request; uploading the linked story queues a pending .theater export and rop6TriggerTheaterExport downloads it (mocked document/URL restored in finally)', () => {
  const { tm, server } = mountUi();
  tm.enter();
  tapName(tm, 'm_pnlBottomBar_Touch_StorageBtn');
  assert.equal(tm.state.screen, 45, 'landed on Storage (45)');

  // Form 45 m_pnlTouch_DownloadStoryBtn is the .theater bundle IMPORT
  // trigger (tap45), not an export: it flips the storage tab and asks the
  // host to import, queuing nothing into server.state.pending.
  const importTap = tapName(tm, 'm_pnlTouch_DownloadStoryBtn');
  assert.equal(tm.state.storageTab, 'download', 'the Form 45 import tap sets storageTab to download');
  assert.equal(importTap.intent, 'theater-import-request', 'the Form 45 tap returns the import intent');
  assert.equal(server.state.pending.length, 0, 'the import tap queues no .theater export');

  // The real export lane is Form 51 upload (tapPopup51Action): create a
  // story, create a scene, link the scene to the story, then upload.
  toForm48(tm, 'wave4-export-story', 'wave4-export-scene');
  tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 1);
  assert.equal(tm.state.screen, 49, 'landed on SceneListEdit (49) to link the scene');
  tapRow(tm, 'm_pnlSceneItem_Touch_SelectBtn', 1);
  tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn');
  assert.equal(tm.state.screen, 48, 'link confirmed back on SceneInStory (48)');

  const story = server.state.stories.find((s) => s.title === 'wave4-export-story');
  assert.ok(story, 'the created story exists in server state');
  assert.equal(tm.state.selStory, story.idx, 'the linked story is the selected story');
  assert.equal(story.scenes.length, 1, '/theater/story/<id> has one linked scene');
  const linkedScene = server.state.scenes.find((s) => s.idx === story.scenes[0]);
  assert.equal(linkedScene?.title, 'wave4-export-scene', 'the linked scene is the created scene');

  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  assert.equal(tm.state.screen, 43, 'back on StoryMenu (43) for the upload row');
  const openUpload = tapRow(tm, 'm_pnlStoryItem_Touch_UploadBtn', 0);
  assert.equal(openUpload.intent, 'theater-popup-open', 'the Form 43 upload twin opens Form 51');
  assert.equal(tm.state.popup?.form, 51, 'upload opens Form 51');
  assert.equal(tm.state.selStory, story.idx, 'Form 51 targets the linked story');

  const uploadTap = tapName(tm, 'm_pnlTouch_UploadBtn');
  assert.equal(uploadTap.intent, 'theater-upload-ok', 'the Form 51 upload succeeds (result_code 0)');
  assert.equal(tm.state.lastResult, 0, 'uploadStory answered result_code 0');
  assert.equal(tm.state.popup, null, 'the upload closes Form 51');

  assert.equal(server.state.pending.length, 1, 'uploadStory enqueues one pending export');
  const item = server.state.pending.at(-1) ?? null;
  assert.ok(item, `the Form 51 upload queues a pending export (intent=${uploadTap.intent})`);
  assert.equal(item.op, 1, 'the queued export is pending op 1');
  assert.equal(item.name, 'wave4-export-story.theater', 'the queued export names <title>.theater');
  assert.ok(String(item.name || '').endsWith('.theater'), `queued export names a .theater file (got ${item.name})`);
  assert.equal(typeof item.payload, 'string', 'queued export carries a string payload');
  assert.ok(item.payload.length > 0, 'queued export payload is non-empty');
  assert.ok(item.payload.includes('scene_count=1'), 'the queued bundle carries the one linked scene');

  const realCreateObjectURL = URL.createObjectURL;
  const mocks = installDomMocks();
  try {
    assert.equal(rop6TriggerTheaterExport(item), true, 'the export trigger downloads');
    assert.equal(mocks.anchors.length, 1, 'one anchor element is created');
    const anchor = mocks.anchors[0];
    assert.equal(anchor.clicks, 1, 'the anchor is clicked');
    assert.equal(anchor.download, item.name, 'the download filename matches the queued name');
    assert.ok(String(item.name).endsWith('.theater'), 'the download is a .theater file');
    assert.equal(anchor.href, 'blob:wave4-export', 'the anchor href comes from URL.createObjectURL');
  } finally {
    mocks.restore();
  }
  assert.equal('document' in globalThis, false, 'the document mock is restored away');
  assert.equal(URL.createObjectURL, realCreateObjectURL, 'the URL mock is restored');
});

function makeTheaterHost(tm, server, spies) {
  const canvas = { dataset: {} };
  let hubScreen = { kind: 'theater', screen: tm };
  const host = createRop6TheaterHost({
    canvas,
    gate: { isCurrent: () => true },
    token: {},
    getMode: () => 'mainmenu',
    getPlay: () => null,
    getHubScreen: () => hubScreen,
    setHubScreen: (v) => { hubScreen = v; },
    getPendingHubScreen: () => null,
    setPendingHubScreen: () => {},
    rop6FetchForm: () => ({ st: 'ready' }),
    formWait: async () => {},
    infoEnsure: async () => {},
    getInfoBytes: () => loadTheater().info,
    patchPolicy: null,
    tables: loadTheater().tables,
    getCash: () => 0,
    createTheaterState: createRoP6TheaterState,
    serializeTheaterDat: () => '',
    parseTheaterDat: () => ({}),
    createTheaterServer: createRoP6TheaterServer,
    buildTheaterBundle: buildRoP6TheaterBundle,
    mountTheater: mountRoP6Theater,
    createTheaterPlay: createRoP6TheaterPlay,
    ROP6_THEATER_GATE_OPEN,
    server,
    mounted: tm,
    robustHost: { storage: { handle: () => null } },
    soundAction: () => null,
    uiSound: () => {},
    uiSoundLinked: () => {},
    maybeHandleImport: () => {},
    parseBundle: parseRoP6TheaterBundle,
    importInto: importIntoRoP6TheaterState,
    openHubScreen: spies.openHubScreen,
    showHelp: spies.showHelp,
    exportBundle: spies.exportBundle,
    planScreen: planRoP6TheaterScreen,
    paintTheaterArt: rop6PaintTheaterArt,
    ctx2d: null,
    dsSet: () => {},
    tkRun: () => 0,
    uiArtHost: () => null,
    oracleStrings: () => ({ hits: '', rows: '' }),
    hubBack: () => {},
    ROP6_DESIGN: { w: 1280, h: 768 },
  });
  return { host, canvas, getHubScreen: () => hubScreen };
}

test('wave4 theater export host drain: createRop6TheaterHost drains the upload-queued .theater export and downloads it via the mocked document/URL', () => {
  const { tm, server } = mountUi();

  // Build a linked story ready for upload, land back on Form 43, and open
  // the Form 51 upload popup through the real Form 43 upload row twin.
  toForm48(tm, 'wave4-drain-story', 'wave4-drain-scene');
  tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 1);
  assert.equal(tm.state.screen, 49, 'landed on SceneListEdit (49) to link the scene');
  tapRow(tm, 'm_pnlSceneItem_Touch_SelectBtn', 1);
  tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn');
  assert.equal(tm.state.screen, 48, 'link confirmed back on SceneInStory (48)');

  const story = server.state.stories.find((s) => s.title === 'wave4-drain-story');
  assert.ok(story, 'the created story exists in server state');
  assert.equal(story.scenes.length, 1, '/theater/story/<id> has one linked scene');
  const linkedScene = server.state.scenes.find((s) => s.idx === story.scenes[0]);
  assert.equal(linkedScene?.title, 'wave4-drain-scene', 'the linked scene is the created scene');

  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  assert.equal(tm.state.screen, 43, 'back on StoryMenu (43) for the upload row');
  const openUpload = tapRow(tm, 'm_pnlStoryItem_Touch_UploadBtn', 0);
  assert.equal(openUpload.intent, 'theater-popup-open', 'the Form 43 upload twin opens Form 51');
  assert.equal(tm.state.popup?.form, 51, 'upload opens Form 51');
  assert.equal(tm.state.selStory, story.idx, 'Form 51 targets the linked story');
  assert.equal(server.state.pending.length, 0, 'no export is queued before the Form 51 upload tap');

  const exportCalls = [];
  const { host } = makeTheaterHost(tm, server, {
    openHubScreen: () => {},
    showHelp: () => {},
    exportBundle: (item) => {
      exportCalls.push(item);
      return rop6TriggerTheaterExport(item);
    },
  });

  const realCreateObjectURL = URL.createObjectURL;
  const mocks = installDomMocks();
  let hostTap = null;
  try {
    const rect = tm.touchRect('m_pnlTouch_UploadBtn');
    assert.ok(rect, 'the Form 51 upload action has a touch rect');
    const c = center(rect);
    hostTap = host.tap(c.x, c.y);
  } finally {
    mocks.restore();
  }
  assert.equal(hostTap?.intent, 'theater-upload-ok', 'the host-tapped Form 51 upload succeeds (result_code 0)');
  assert.equal(tm.state.lastResult, 0, 'uploadStory answered result_code 0');
  assert.equal(tm.state.popup, null, 'the upload closes Form 51');
  assert.equal(server.state.pending.length, 0, 'the host drains server.state.pending');
  assert.ok(exportCalls.length >= 1, 'the host drains the queued export through exportBundle');
  assert.equal(exportCalls.length, 1, 'exactly one export is drained through exportBundle');
  const item = exportCalls[0];
  assert.equal(item.op, 1, 'the drained export is pending op 1');
  assert.equal(item.name, 'wave4-drain-story.theater', 'the drained export names <title>.theater');
  assert.ok(String(item.name || '').endsWith('.theater'), 'the drained export is a .theater file');
  assert.equal(typeof item.payload, 'string', 'the drained export carries a string payload');
  assert.ok(item.payload.length > 0, 'the drained export payload is non-empty');
  assert.ok(item.payload.includes('scene_count=1'), 'the drained bundle carries the one linked scene');
  assert.equal(mocks.anchors.length, 1, 'rop6TriggerTheaterExport creates one anchor element');
  assert.ok(mocks.anchors.some((a) => a.clicks === 1 && a.download === item.name),
    'the drained export downloads through the anchor click');
  assert.equal(mocks.anchors[0].href, 'blob:wave4-export', 'the anchor href comes from URL.createObjectURL');
  assert.equal('document' in globalThis, false, 'the document mock is restored away');
  assert.equal(URL.createObjectURL, realCreateObjectURL, 'the URL mock is restored');
});

test('wave4 form47 host routing: PointShop/PostBox/Option open their hub screens with returnTo theater; Help routes to showHelp', () => {
  const { tm, server } = mountUi();
  tm.enter();
  tapName(tm, 'm_pnlBottomBar_Touch_OtherBtn');
  assert.equal(tm.state.screen, 47, 'landed on OtherMenu (47)');

  const openCalls = [];
  const helpCalls = [];
  const { host, canvas } = makeTheaterHost(tm, server, {
    openHubScreen: (screen, opts) => openCalls.push([screen, opts]),
    showHelp: (r) => helpCalls.push(r),
    exportBundle: () => {},
  });

  const tapByName = (name) => {
    const rect = tm.touchRect(name);
    assert.ok(rect, `rect ${name} on screen ${tm.state.screen}`);
    const c = center(rect);
    return host.tap(c.x, c.y);
  };

  let r = tapByName('m_pnlTouch_PointShopBtn');
  assert.equal(r.intent, 'theater-pointshop');
  r = tapByName('m_pnlTouch_PostBoxBtn');
  assert.equal(r.intent, 'theater-postbox');
  r = tapByName('m_pnlTouch_OptionBtn');
  assert.equal(r.intent, 'theater-option');
  assert.deepEqual(openCalls, [
    ['cashshop', { returnTo: 'theater' }],
    ['postbox', { returnTo: 'theater' }],
    ['options', { returnTo: 'theater' }],
  ], 'each Form 47 tile routes to its hub screen with returnTo theater');

  // Help: fresh mount on the story menu bottom bar
  const second = mountUi();
  second.tm.enter();
  const helpSeen = [];
  const secondHost = makeTheaterHost(second.tm, second.server, {
    openHubScreen: () => { throw new Error('help must not open a hub screen'); },
    showHelp: (info) => helpSeen.push(info),
    exportBundle: () => {},
  });
  const rect = second.tm.touchRect('m_pnlBottomBar_Touch_HelpBtn');
  assert.ok(rect, 'the bottom HelpBtn rect resolves on 43');
  const c = center(rect);
  const hr = secondHost.host.tap(c.x, c.y);
  assert.equal(hr.key, 'help_url_story', 'the story help key rides the intent');
  assert.equal(helpSeen.length, 1, 'showHelp fires once');
  assert.equal(helpSeen[0].key, 'help_url_story', 'showHelp receives the help intent');
  assert.equal(secondHost.canvas.dataset.rop6TheaterHelp, 'help_url_story', 'the help key publishes to the canvas');
  void canvas;
});

test('wave4 hub-menus returnTo: cashshop/postbox close and options step-back with returnTo theater invoke tmResume', () => {
  const hostState = createRop6HostState();
  const canvas = { dataset: {} };
  const resumeCalls = [];
  let enterCalls = 0;
  const deps = {
    hostState,
    canvas,
    ctx2d: { save() {}, restore() {}, setTransform() {}, fillRect() {} },
    boot: { tables: null },
    assetsHost: { infoBytes: null },
    gate: { isCurrent: () => true },
    token: {},
    patchPolicy: null,
    titleHosts: {},
    fetchBytes6: async () => new Uint8Array(),
    fetchJson6: async () => ({}),
    rop6Txt: null,
    rop6TxtFontReady: () => false,
    rop6TxtDraw: () => null,
    rop6PpText: () => {},
    rop6PaintCtxOf: (c) => c,
    rop6VpfSteadyBlit: () => {},
    paintShopOp: () => false,
    rop6Ph2Landed: () => {},
    rop6FetchForm: () => ({ st: 'loading' }),
    rop6FormWait: async () => {},
    rop6InfoEnsure: async () => {},
    rop6FetchMenuForms: () => {},
    rop6DsSet: () => {},
    refusalOf: (e) => String(e?.message ?? e),
    robustHost: { storage: { handle: () => null } },
    ensurePlay: () => null,
    enterPlay: () => {},
    tmEnter: () => { enterCalls += 1; },
    tmTap: () => {},
    tmPaint: () => 0,
    tmResume: () => { resumeCalls.push('resume'); return { resumed: 'theater' }; },
    thmPublish: () => {},
    thmHideInput: () => {},
    vpfSpriteEnsure: () => {},
    vpfImageEnsure: () => {},
    uiArtHost: () => null,
    notify: () => {},
    attachCostumeCatalog: () => {},
    rop6VpfCharacterPortrait: () => 0,
    couponNetEnsure: () => null,
    recommendOpen: () => ({}),
    toolsHost: () => ({ couponScreen: {} }),
    overlays: {
      popupMountReady: () => {},
      popupOpen: () => {},
      uiSound: () => {},
      uiSoundLinked: () => {},
      applyOptionIntent: () => {},
      applyFullView: () => {},
      ingTalentPopEnd: () => {},
    },
    gameStartAudio: () => {},
    warmOwedArt: () => {},
    deferEntryFire: () => {},
    play: null,
    mode: 'mainmenu',
    tkRun: 0,
  };
  const hub = createRop6HubMenusHost(deps);

  hostState.hub.screen = { kind: 'cashshop', returnTo: 'theater', feedback: {}, confirmation: {} };
  const closed = hub.ciIntent({ type: 'cashshop-close' });
  assert.deepEqual(closed, { resumed: 'theater' }, 'cashshop close returns the theater resume');
  assert.deepEqual(resumeCalls, ['resume'], 'cashshop close invokes tmResume');
  assert.equal(enterCalls, 0, 'resume never falls back to a fresh enter');

  hostState.hub.screen = { kind: 'postbox', returnTo: 'theater' };
  hub.ciIntent({ type: 'postbox-close' });
  assert.equal(resumeCalls.length, 2, 'postbox close invokes tmResume again');

  hostState.hub.screen = { kind: 'options', returnTo: 'theater', screen: { dirty: () => false } };
  hub.stepBackSubscreen();
  assert.equal(resumeCalls.length, 3, 'options step-back invokes tmResume');

  hostState.hub.screen = { kind: 'cashshop', returnTo: null, feedback: null, confirmation: null };
  hub.ciIntent({ type: 'cashshop-close' });
  assert.equal(resumeCalls.length, 3, 'a null returnTo never resumes the theater');
  assert.equal(hostState.hub.screen, null, 'a null returnTo closes back to the hub');
});

test('wave4 form50 preserve: openNamePopup keeps the current title/search as initial+value; null/undefined confirm commits the preserved value', () => {
  const { tm, serverState } = mountUi();
  toForm48(tm, 'orig-title', 'scene-a');
  tapName(tm, 'm_sgStoryNameItem_Touch_EditBtn');
  assert.equal(tm.state.popup?.form, 50, 'rename opens Form 50');
  assert.equal(tm.state.popup.mode, 'story-rename');
  assert.equal(tm.state.popup.initial, 'orig-title', 'the current title is preserved as initial');
  assert.equal(tm.state.popup.value, 'orig-title', 'the current title is preserved as value');

  // mouse confirm (no text argument): the preserved value must commit
  const r = tapName(tm, 'm_pnlTouch_CreateBtn');
  assert.equal(r.intent, 'theater-name-confirm');
  assert.equal(tm.state.popup, null, 'the popup closes on confirm');
  assert.equal(serverState.stories[0].title, 'orig-title', 'the preserved title commits (never cleared)');
  assert.equal(tm.state.stories[0].title, 'orig-title', 'the UI story keeps its title');

  // board-search: preserved query commits on an explicit null text
  const second = mountUi();
  second.tm.enter();
  tapName(second.tm, 'm_pnlBottomBar_Touch_BoardBtn');
  assert.equal(second.tm.state.screen, 46, 'landed on Board (46)');
  second.tm.state.boardSearch = '보관된 검색어';
  tapName(second.tm, 'm_pnlTouch_TabSearch');
  assert.equal(second.tm.state.popup?.form, 50, 'search opens Form 50');
  assert.equal(second.tm.state.popup.mode, 'board-search');
  assert.equal(second.tm.state.popup.initial, '보관된 검색어', 'the current query is preserved as initial');
  assert.equal(second.tm.state.popup.value, '보관된 검색어', 'the current query is preserved as value');

  const sr = tapName(second.tm, 'm_pnlTouch_SearchBtn', null);
  assert.equal(sr.intent, 'theater-name-confirm');
  assert.equal(second.tm.state.boardSearch, '보관된 검색어', 'a null-text confirm commits the preserved query');

  // and again with an omitted (undefined) text argument
  tapName(second.tm, 'm_pnlTouch_TabSearch');
  assert.equal(second.tm.state.popup.value, '보관된 검색어', 'reopening preserves the query again');
  tapName(second.tm, 'm_pnlTouch_SearchBtn');
  assert.equal(second.tm.state.boardSearch, '보관된 검색어', 'an undefined-text confirm commits the preserved query');
});

test('wave4 form51 spoiler + help: Left/Right cycle all seven levels modulo 7; EntryHelpBtn returns the board help intent', () => {
  const { tm } = mountUi();
  tm.enter();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'up-story');
  tapRow(tm, 'm_pnlStoryItem_Touch_UploadBtn', 0);
  assert.equal(tm.state.popup?.form, 51, 'upload opens Form 51');
  assert.equal(tm.state.upload.sp, 0, 'spoiler starts at level 0');

  const seen = [tm.state.upload.sp];
  for (let i = 0; i < 7; i += 1) {
    const r = tapName(tm, 'm_pnlTouch_SpoilerRightBtn');
    assert.equal(r.intent, 'theater-upload-sp', 'right cycles the spoiler level');
    seen.push(tm.state.upload.sp);
  }
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 0], 'Right walks 0..6 then wraps modulo 7');

  let r = tapName(tm, 'm_pnlTouch_SpoilerLeftBtn');
  assert.equal(r.intent, 'theater-upload-sp', 'left cycles the spoiler level');
  assert.equal(tm.state.upload.sp, 6, 'Left from 0 wraps to 6');
  r = tapName(tm, 'm_pnlTouch_SpoilerLeftBtn');
  assert.equal(tm.state.upload.sp, 5, 'Left continues down modulo 7');

  const help = tapName(tm, 'm_pnlTouch_EntryHelpBtn');
  assert.ok(['theater-help-open', 'theater-help'].includes(help.intent),
    `EntryHelpBtn opens help (intent=${help.intent})`);
  assert.equal(help.key, 'help_url_board', 'EntryHelpBtn carries the board help key');
});

test('wave4 overlay close: rop6HandleOverlayPopupClose dismisses ov.popupNotice without crashing and returns true', () => {
  let printResolved = false;
  const play = {
    resolvePrintPopup() { printResolved = true; },
  };
  const ov = { popupNotice: true, popupShop: false, popupSaveResult: false, popupSaveLoad: false, popupOpt: null };
  const handled = rop6HandleOverlayPopupClose({ close: { confirm: true }, ov, play });
  assert.equal(handled, true, 'a notice dismissal is handled');
  assert.equal(ov.popupNotice, false, 'popupNotice clears');
  assert.equal(printResolved, false, 'the print popup never resolves behind a notice');

  const ov2 = { popupNotice: true };
  assert.equal(rop6HandleOverlayPopupClose({ close: { confirm: false }, ov: ov2 }), true,
    'notice dismissal needs no play at all');
  assert.equal(ov2.popupNotice, false);

  const ov3 = { popupNotice: true };
  assert.equal(rop6HandleOverlayPopupClose({ close: null, ov: ov3, play }), false, 'a null close dismisses nothing');
  assert.equal(ov3.popupNotice, true, 'a null close leaves the notice standing');
});
