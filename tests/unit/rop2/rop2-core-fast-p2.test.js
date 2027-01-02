// Consolidated unit suite (11 source files): tests/unit/rop2/rop2-core-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createProfile, DEFAULT_OPTIONS } from '../../../src/platform/classic/profile.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { decodeOptionSave, encodeOptionSave, OPTION_SAVE_BYTES } from '../../../src/packs/rop2/domain/saves.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { createEvtSprResolver } from '../../../src/packs/rop2/presentation/render/effects.js';
import { drawSpriteCell, parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { describeRoP2MainMenuDraw, describeRoP2MenuFrameBackDraw, describeRoP2TitleDraw, ROP2_MAIN_MENU_MOTION, ROP2_MAIN_MENU_ROWS } from '../../../src/packs/rop2/presentation/render/title.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { applyDoorGate, bankView, drainToIdle, EXPIRY_CHUNK, liveHotspotIds, loadWorld, newSession, openingBankOf, replayStepsAccept } from '../../fixtures/rop2-route-gates/gates.mjs';
import { enterHopVerdicts, terminalGateOk } from '../../fixtures/rop2-routes/derive.mjs';
import { timedHost } from '../../helpers/rop2-s13-r4-host.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

async function withStrictOriginalPolicyAsync(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return await fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-opening-cinematic.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-opening-cinematic", async () => {
function loadScenario() {
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  return loadRoP2Scenario(mapsJson);
}

function buildSession() {
  const scenario = loadScenario();
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(manifest.records.map((record) => record.name)),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  const session = new Rop2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
    evtSprResolver: resolver,
  });
  return { scenario, session };
}

/** Drive ticks until the session parks on dialogue (or the guard trips). Returns tick count. */
function driveToDialogue(session, limit = 500, note = null) {
  let ticks = 0;
  while (session.wait !== 'dialogue') {
    assert.ok(ticks < limit, `no dialogue park within ${limit} ticks (wait=${session.wait})`);
    assert.equal(session.wait === 'select' || session.wait === 'popup', false, `unexpected ${session.wait} wait`);
    session.tick();
    ticks += 1;
    if (note) note();
  }
  return ticks;
}

test('rop2 opening cinematic: op14 slots live and the fade completes at the first park', () => withStrictOriginalPolicy(() => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  // loadMap's pump runs op53 then parks on the op21 yield (the entry
  // dispatch runs from the next tick's postDrain) — the map is hidden.
  assert.equal(session.wait, 'yield');
  assert.deepEqual(session.mapDelete, { on: 1, color: 0 });
  const ticks = driveToDialogue(session);
  // f24 (cond 19): T1 op66 + op53 + op59[1,..,1] arm, T2..T3 its procEvt
  // frames, T4 op10[20], T24 op14 (one-frame yield), T25 op59[0,..,20] arm,
  // T26..T46 the 21-frame off-fade, T47 op10[30], T77 op37[88] parks.
  // [vm-parity] op10 is the tickMovie case-10 DELAY (@0x3df9c-0x3dfb4
  // `ldr r2,[ev,#4]; sub #1; str; cmp #0; bgt busy`): op10[N] executed on
  // frame F resumes on frame F+N (T4+20 = T24, T47+30 = T77). The old
  // one-frame yield gave 29.
  assert.equal(ticks, 77);
  assert.equal(session.dialogue.textId, 88);
  // Both op14 slots loop mot 0, centred, advanced once per event frame plus
  // the talk-double on the parking tick: the load frame T24 + T25..T77 (53)
  // + the talk-double = 55 advances. EVT_00 mot 0 has 28 cells (counter 55
  // → cell 55 % 28 = 27); EVT_01 mot 0 has 1 cell, and the SP overrun store
  // (drawn > max → store 0, then ++) pins its counter at 1, drawing cell 0 —
  // the native loop quirk. [vm-parity] 26 → 27 follows only from the op10
  // delay frames above (the advance rule is unchanged).
  assert.deepEqual(session.evtSpr, [
    { id: 0, mot: 0, mode: 1, pos: 4, frame: 27, loaded: true, drawnFrame: 25, drawnPasses: [25, 26] },
    { id: 1, mot: 0, mode: 1, pos: 4, frame: 1, loaded: true, drawnFrame: 1, drawnPasses: [1, 1] },
  ]);
  assert.equal(session.evtSprFlag, 1);
  // The off-fade completed: overlay off, level 0, no busy.
  assert.deepEqual(session.ptone, { on: 0, mode: 0, level: 0, color: 0, target: 100, step: 251, counter: 0 });
  assert.deepEqual(session.screenFx, { kind: 0, active: false });
  assert.deepEqual(session.mosaic, { level: 0, step: 0, counter: 0 });
}));

test('rop2 op54: camera-state fade spans the native 10-frame in / 21-frame out ramps', () => {
  const { session } = buildSession();
  session.mapDelete.on = 1;

  session.setMapFadeInOut(0, 0, 10);
  assert.deepEqual(session.mapFade, { level: 1, step: 10, busy: true, dir: 0, param: 10 });
  assert.equal(session.mapDelete.on, 0, 'fade-in reveals the map beneath its opaque overlay immediately');
  assert.equal(session.camFx.state, 16);
  assert.equal(session.camFx.effOn, 1);
  const inLevels = [];
  while (session.mapFade.busy) {
    assert.ok(inLevels.length < 20, 'fade-in did not terminate');
    session.stepCameraFx();
    inLevels.push(session.mapFade.level);
  }
  assert.deepEqual(inLevels, [11, 21, 31, 41, 51, 61, 71, 81, 91, 100]);
  assert.equal(session.mapDelete.on, 0);
  assert.equal(session.camFx.state, 0);
  assert.equal(session.camFx.effOn, 0);

  session.setMapFadeInOut(1, 1, 20);
  assert.deepEqual(session.mapFade, { level: 100, step: 251, busy: true, dir: 1, param: 20 });
  assert.equal(session.mapDelete.color, 0x00ffffff);
  const outLevels = [];
  while (session.mapFade.busy) {
    assert.ok(outLevels.length < 30, 'fade-out did not terminate');
    session.stepCameraFx();
    outLevels.push(session.mapFade.level);
  }
  assert.equal(outLevels.length, 21);
  assert.deepEqual(outLevels.slice(0, 3), [95, 90, 85]);
  assert.deepEqual(outLevels.slice(-3), [5, 0, 0]);
  assert.equal(session.mapDelete.on, 1, 'fade-out hides the map on its terminal frame');
  assert.equal(session.camFx.state, 0);
  assert.equal(session.camFx.effOn, 0);
});

test('rop2 opening cinematic: EVT_23 logo holds through the native op54 ten-frame reveal', () => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  for (const expected of [88, 89, 90, 91, 92, 93]) {
    driveToDialogue(session);
    assert.equal(session.dialogue.textId, expected);
    if (expected !== 93) session.advanceDialogue();
  }

  session.advanceDialogue();
  let guard = 0;
  while (!session.mapFadeWait) {
    assert.ok(guard++ < 500, `opening never armed the logo reveal (wait=${session.wait})`);
    assert.notEqual(session.dialogue?.textId, 94, 'dialogue 94 arrived before the op54 logo hold');
    session.tick();
  }
  assert.equal(session.evtSpr[0]?.id, 23);
  assert.deepEqual(session.mapFade, { level: 1, step: 10, busy: true, dir: 0, param: 10 });

  const levels = [];
  while (session.mapFadeWait) {
    assert.ok(levels.length < 20, 'opening logo reveal did not terminate');
    session.tick();
    levels.push(session.mapFade.level);
  }
  // [vm-parity] Ten procCamera steps, then ONE more park frame: tickMovie's
  // Map_isEffOn arm @0x3dfe4-0x3dff8 returns busy after the step that ends
  // the ramp (`bl Map_procCamera; mov r0,#1`); the script resumes on the
  // next frame, which starts with Map_isEffOn == 0 (@0x3dfec beq).
  assert.deepEqual(levels, [11, 21, 31, 41, 51, 61, 71, 81, 91, 100, 100]);
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.dialogue.textId, 94);
});

test('rop2 opening cinematic: six textboxes park; op12 mots run 1..5; op11 clears', () => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  const parks = [];
  const motTrail = [];
  let seenEffects = 0;
  const noteOp12 = () => {
    const fresh = session.effects.slice(seenEffects);
    seenEffects = session.effects.length;
    for (const effect of fresh) {
      if (effect.type === 'effectImage' && effect.opcode === 12) {
        motTrail.push([session.evtSpr[0] ? session.evtSpr[0].mot : null, session.evtSpr[1] ? session.evtSpr[1].mot : null]);
      }
    }
  };
  driveToDialogue(session, 500, noteOp12);
  for (const expected of [88, 89, 90, 91, 92, 93]) {
    assert.equal(session.wait, 'dialogue');
    assert.equal(session.dialogue.textId, expected);
    parks.push(expected);
    if (expected === 93) {
      // Single-cell play-once mots completed: frozen at frame 0, flag cleared.
      assert.equal(session.evtSpr[0].mode, 2);
      assert.equal(session.evtSpr[1].mode, 2);
      assert.equal(session.evtSprFlag, 0);
    }
    session.advanceDialogue();
    noteOp12();
    if (expected === 93) break;
    driveToDialogue(session, 500, noteOp12);
  }
  assert.deepEqual(parks, [88, 89, 90, 91, 92, 93]);
  // Past 93: op12[1,5,0], the 51-frame purple fade, the 21-frame mosaic,
  // then the first op11 — all before the next park.
  let guard = 0;
  for (;;) {
    assert.ok(guard++ < 500, 'first op11 never executes');
    const before = session.effects.length;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
    noteOp12();
    const fresh = session.effects.slice(before);
    if (fresh.some((effect) => effect.type === 'effectImage' && effect.opcode === 11)) break;
  }
  assert.deepEqual(motTrail, [[0, 1], [0, 2], [0, 3], [1, 3], [1, 4], [1, 5]]);
  // op11 frees the handles but keeps the stale slot bytes (count back to 0).
  assert.deepEqual(session.evtSpr, [
    { id: 0, mot: 1, mode: 2, pos: 4, frame: 0, loaded: false, drawnFrame: 0, drawnPasses: [0] },
    { id: 1, mot: 5, mode: 2, pos: 4, frame: 10, loaded: false, drawnFrame: 10, drawnPasses: [10] },
  ]);
  assert.equal(session.evtSprCount, 0);
  // The purple on-fade ended ON at full level; the mosaic pulse ended at 100.
  assert.equal(session.ptone.on, 1);
  assert.equal(session.ptone.level, 100);
  assert.equal(session.mosaic.level, 100);
  assert.equal(session.mapDelete.on, 1);
  // The next load reuses slot 0 and keeps its stale frame counter.
  guard = 0;
  for (;;) {
    assert.ok(guard++ < 500, 'op13[23] never executes');
    const before = session.effects.length;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
    const fresh = session.effects.slice(before);
    if (fresh.some((effect) => effect.type === 'effectImage' && effect.opcode === 13)) break;
  }
  // Stale frame 0 + the execution tick's own advance.
  assert.deepEqual(session.evtSpr[0], { id: 23, mot: 0, mode: 1, pos: 4, frame: 1, loaded: true, drawnFrame: 0, drawnPasses: [0] });
  assert.equal(session.evtSprCount, 1);
  // Slot 1 is reused later with frame reset to 0 (S04-V02 @0x72a1c), then advanced once to 1.
  guard = 0;
  for (;;) {
    assert.ok(guard++ < 2000, 'op13[24] never executes');
    const before = session.effects.length;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick();
    const fresh = session.effects.slice(before);
    if (fresh.some((effect) => effect.type === 'effectImage' && effect.opcode === 13)) break;
  }
  assert.equal(session.evtSpr[1].id, 24);
  assert.equal(session.evtSpr[1].frame, 1);
  assert.equal(session.evtSprCount, 2);
});

test('rop2 opening cinematic: full walk to idle is 49 textboxes, one select, three popups', () => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  // The headless playthrough oracle (tests/headless/rop2-host-play.mjs):
  // D88..D117, S2 (untimed op65, cursor seeds the drain's row-0 answer),
  // D119..D137, then profile 0/10 + keyword 7 popups, then room idle.
  const parks = [];
  let select = null;
  let guard = 0;
  for (;;) {
    assert.ok(guard++ < 20000, `opening never idles (wait=${session.wait})`);
    const wait = session.wait;
    if (wait === 'dialogue') {
      parks.push(`D${session.dialogue.textId}`);
      session.advanceDialogue();
    } else if (wait === 'select') {
      assert.equal(select, null, 'a second select waits in the opening');
      select = {
        options: session.select.options.map((o) => o.labelText),
        timer: session.select.timerSeconds,
        cursor: session.select.selected,
        opcode: session.select.opcode,
      };
      parks.push(`S${session.select.options.length}`);
      session.respondSelect(0);
    } else if (wait === 'popup') {
      parks.push(`P${session.popup.type}`);
      session.dismissPopup();
    } else if (wait === null || wait === undefined) {
      if (!session.busy) break;
      session.tick();
    } else {
      session.tick();
    }
  }
  const expected = [];
  for (let id = 88; id <= 117; id += 1) expected.push(`D${id}`);
  expected.push('S2');
  for (let id = 119; id <= 137; id += 1) expected.push(`D${id}`);
  expected.push('P3', 'P3', 'P2');
  assert.deepEqual(parks, expected);
  assert.equal(parks.filter((p) => p.startsWith('D')).length, 49);
  assert.deepEqual(select, { options: ['본다', '필요없다'], timer: 0, cursor: 0, opcode: 65 });
  assert.equal(session.mapId, 0);
  assert.deepEqual(session.mapDelete, { on: 0, color: 0 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-p2l9-r4-01-ctx-wall-anchor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-p2l9-r4-01-ctx-wall-anchor", async () => {
/**
 * P2L9-INT-01 — timed-minigame ctx clock across the arm/gate boundary.
 *
 * GameFrame_HideNotify @0x43158 and GameFrame_ShowNotify @0x43138 never write
 * the minigame ctx timer. Balance_drawTimer @0x66f30 and @0x66f58 each call
 * MC_knlCurrentTime, and @0x66cb4 takes the result branch when the displayed
 * seconds are 0 (remaining < 1000). MC_knlSetTimer @0x79bb4 arms after the
 * show samples, and timerLoop @0x80a6c samples again. The ctx clock keeps the
 * signed wall delta from the ShowNotify sample through that later read.
 * Playtime and the chapter timer stay on their own resume anchors.
 */

async function resumeSlot6() {
  const e = timedHost({ slot: 6, start: 10000, head: 10050 });
  e.frame();
  const h = e.h.sandbox;
  h.rop2Host.audio.suspend = () => { e.now += 20; };
  h.rop2Host.audio.resume = () => { e.now += 30; };
  const origAccrue = e.session.accruePlayTime;
  e.session.accruePlayTime = function (...args) {
    const value = origAccrue.apply(this, args);
    e.now += 3;
    return value;
  };
  const origPause = e.session.pausePlayTime;
  e.session.pausePlayTime = function (...args) {
    const value = origPause.apply(this, args);
    e.now += 3;
    return value;
  };
  h.rop2OnAppHide();
  e.now = 18960;
  let armed = false;
  h.Date.now = () => {
    if (h.rop2.chapterClockSampleAt > 0 && !armed) {
      e.now += 5;
      armed = true;
    }
    return e.now;
  };
  h.rop2OnAppShow();
  const admitted = await h.rop2FrameOwnerOnce(18960);
  e.session.accruePlayTime = origAccrue;
  e.session.pausePlayTime = origPause;
  return { e, h, admitted };
}

test('P2L9-INT-01 Balance slot 6 drawTimer reaches secs 0 at wall 19008 without moving playtime or chapter', async () => {
  const { e, h, admitted } = await resumeSlot6();
  assert.equal(admitted, false, 'the arm millisecond is not a guest frame (timerLoop @0x80aa4)');
  assert.equal(h.rop2Mini.clockMs, 18990, 'ShowNotify stamps the ctx clock at its own sample');
  assert.equal(h.rop2.gameplayResumeAt, 18990);
  assert.equal(h.rop2.chapterClockSampleAt, 18993);
  assert.equal(h.rop2FrameLastSample, 18998, 'MC_knlSetTimer @0x79bb4 is later than the show sample');
  assert.equal(h.rop2FrameDue, 19008);

  e.now = 19008;
  h.Date.now = () => e.now;
  e.frame(e.now - h.rop2FrameLastSample);

  assert.equal(h.rop2Mini.clockMs, 19008, 'ctx wall includes the 8 ms between showAt and the arm');
  assert.equal(e.state.timer.startMs, 10000);
  assert.equal(e.state.timer.durationMs, 10000);
  const secs = e.state.frameOps.find((op) => 'secs' in op)?.secs;
  assert.equal(secs, 0, '992 ms remain; Balance_drawTimer @0x66cb4 takes secs == 0');
  assert.equal(e.state.popup, 'success', 'CheckSucFail @0x64178 / SetPop @0x66f20');
  assert.equal(e.session.game.playTimeMs, 100088, 'playtime stays on the PlaytimePause resume anchor');
  assert.equal(e.session.game.timer2.elapsedMs, 100088, 'chapter stays on the TimerPause resume anchor');
  assert.equal(e.session.game.timer2.paused, true, 'SetPop pauses the chapter timer');
  assert.equal(h.rop2.miniCtxWallAt, null, 'the show stamp is consumed once');
});

test('P2L9-INT-01 the ctx wall delta stays signed when the clock steps backward after ShowNotify', async () => {
  const { e, h } = await resumeSlot6();
  assert.equal(h.rop2Mini.clockMs, 18990);
  e.now = 18975;
  h.Date.now = () => e.now;
  e.frame(10);
  assert.equal(h.rop2Mini.clockMs, 18975, 'a backward currentTime sample is kept (no floor at the show stamp or the slice)');
  assert.equal(e.state.popup, 'play');
  assert.equal(h.rop2.miniCtxWallAt, null);
});

test('P2L9-INT-01 repeated hide before first guest frame preserves unconsumed independent ctx wall anchor', async () => {
  // GameFrame_HideNotify @0x43158 and ShowNotify @0x43138 never pause minigame ctx.
  // Balance_drawTimer @0x66f30 / 0x66f58 reads live currentTime; remaining < 1000
  // takes the result branch @0x66cb4 (secs == 0 -> success).
  const e = timedHost({ slot: 6, start: 10000, head: 10050 });
  const h = e.h.sandbox;
  h.rop2Host.audio.resume = () => {};
  e.frame();
  assert.equal(h.rop2Mini.clockMs, 10050);

  // First hide
  e.now = 10070;
  h.rop2OnAppHide();
  assert.equal(h.rop2Mini.clockMs, 10070);

  // First show: show body runs on the next frame owner attempt.
  // Independent clock samples on resume: show=18980, playtime=18983, chapter=18986, arm=gate=18990
  e.now = 18980;
  h.rop2OnAppShow();
  const samples = [18980, 18983, 18986, 18990, 18990];
  h.Date.now = () => (samples.length ? samples.shift() : e.now);
  const first = await h.rop2FrameOwnerOnce(18979);
  assert.equal(first, false, 'same-ms gate rejects guest frame');
  assert.equal(h.rop2Mini.clockMs, 18980, 'ShowNotify stamps ctx clock at its own sample');
  assert.equal(h.rop2.gameplayResumeAt, 18983);
  assert.equal(h.rop2.miniCtxWallAt, 18980, 'unconsumed ctx wall anchor remains intact');

  // Second hide before any admitted guest frame: must consume signed hideNow - miniCtxWallAt (15 ms),
  // not playtime activeFracMs (12 ms), banking the unconsumed 3 ms difference.
  e.now = 18995;
  h.Date.now = () => e.now;
  h.rop2OnAppHide();
  assert.equal(h.rop2Mini.clockMs, 18995, 'ctx wall includes all 15 ms between showAt and second hide');
  assert.equal(h.rop2.miniCtxWallAt, null, 'miniCtxWallAt consumed and cleared');

  // Second show
  e.now = 19002;
  h.rop2OnAppShow();
  const secondRejected = await h.rop2FrameOwnerOnce(e.now);
  assert.equal(secondRejected, false);
  assert.equal(h.rop2Mini.clockMs, 19002);
  assert.equal(h.rop2.miniCtxWallAt, 19002);

  // First admitted resumed frame at 19003
  e.now = 19003;
  const admitted = await h.rop2FrameOwnerOnce(e.now);
  assert.equal(admitted, true);
  assert.equal(h.rop2Mini.clockMs, 19003, 'total elapsed ctx wall time is exact (19003)');
  assert.equal(h.rop2.miniCtxWallAt, null);

  const secs = e.state.frameOps?.find((op) => 'secs' in op)?.secs;
  assert.equal(secs, 0, '997 ms remain; Balance_drawTimer @0x66cb4 takes secs == 0');
  assert.equal(e.state.popup, 'success', 'takes success outcome');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-route-gates.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-route-gates", async () => {
/** Pack-2 route-gate pin (no browser) — the gates pack 3 asserts at test time,
 *  ported beside the green 30/30 replay (`tests/rop2-g5-routes.test.js`,
 *  untouched). Nothing here re-derives or weakens anything: every frozen
 *  `tests/fixtures/rop2-routes/ending-N.json` is read, never written, and the
 *  deriver-side `enterHopVerdicts` / `terminalGateOk` from
 *  `tests/fixtures/rop2-routes/derive.mjs` are imported, not copied.
 *
 * Ported from `tests/rop3-routes.test.js` (read, not paraphrased):
 *  1. NEGATIVE fabricated-door probes — `{door:9999}` refused with
 *     /not a live hotspot/ at the opening; the timer-expiry chunk (13) never
 *     taken as a door verb in any frozen route (TIME tails use the honest
 *     `{waitTimer:'expire'}`). DIVERGENCE PINNED: pack 3 asserts chunk 3 is
 *     never a hotspot; pack 2 CANNOT assert that for 13 — event id 13 is a
 *     genuine scene-0 hotspot (door ids and cond-chunk numbers share a
 *     namespace), so the portable core is refusal-of-fabrication + no-door-13
 *     in the corpus, asserted below.
 *  2. PER-ENTER loader-hop gate with LIVE opening-bank re-derivation — the
 *     step-0 bank is rebuilt here through the replay path (`openingBankOf`,
 *     never the recorded field) and must equal the frozen step-0 bank; then
 *     every `enter` in every route must be LEGITIMATE (R1 walk-first, R2
 *     no-chain, R3 no-satisfied-door/edge).
 *  3. TERMINAL gate — a terminal `{enter:N}` stands only when a static cond
 *     ref into the terminal func is satisfied by the final two banks; walk
 *     terminals (door/edge/waitTimer) are not audited.
 *
 * Plus the bite proof: a forged `{enter:5}` teleport with VM-true
 * (self-consistent) banks PASSES the replay's step checks yet is REJECTED by
 * both loader-hop gates — the exact forgery the replay alone would accept.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ROUTES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
const routeFile = (id) => path.join(ROUTES_DIR, `ending-${id}.json`);
const routeIds = [...Array(30).keys()].filter((id) => fs.existsSync(routeFile(id)));
assert.ok(routeIds.length === 30, `expected all 30 frozen routes, found ${routeIds.length}`);
const load = (id) => JSON.parse(fs.readFileSync(routeFile(id), 'utf8'));
const world = loadWorld();

test('NEGATIVE: a non-hotspot {door:N} target is REFUSED (no fabricated door)', () => {
  const session = newSession(world);
  session.loadMap(0);
  drainToIdle(session, [0]); // the opening select answered 0 (probe-local, never compared to frozen banks)
  const hot = liveHotspotIds(session);
  assert.ok(hot.size > 0, 'the opening scene must expose real hotspots for the rule to be meaningful');
  const bogus = 9999;
  assert.ok(!hot.has(bogus));
  assert.throws(() => applyDoorGate(session, bogus, 0),
    /not a live hotspot/, 'a fabricated door target must be refused');
});

test('NEGATIVE: the timer-expiry chunk is never taken as a door verb (honest clock only)', () => {
  assert.equal(EXPIRY_CHUNK, 13, 'pack 2 timer-expiry dispatch chunk');
  // DIVERGENCE from pack 3, pinned not hidden: pack 3 asserts chunk 3 is never
  // a hotspot. Pack 2 cannot — event id 13 IS a genuine scene-0 hotspot (door
  // event ids and cond-chunk numbers share a namespace), so a blanket
  // "{door:13} always refused" probe would false-positive on honest play.
  const session = newSession(world);
  session.loadMap(0);
  drainToIdle(session, [0]); // probe-local answer, never compared to frozen banks
  assert.ok(liveHotspotIds(session).has(13), 'scene-0 hotspot 13 exists: the chunk-3 probe does not transfer byte-for-byte');
  // The portable core that DOES transfer: no frozen route takes the expiry
  // chunk as a door verb anywhere, and every TIME-GAMEOVER tail (3/4/6/22/27)
  // ends in the honest {waitTimer:'expire'} clock step.
  for (const id of routeIds) {
    const route = load(id);
    for (const step of route.steps) {
      assert.notEqual(step.action.door, EXPIRY_CHUNK,
        `ending ${id} step ${step.n}: {door:13} is the timer-expiry facade — use {waitTimer:'expire'}`);
    }
  }
  for (const id of [3, 4, 6, 22, 27]) {
    const route = load(id);
    const last = route.steps.at(-1);
    assert.equal(last.action.waitTimer, 'expire', `ending ${id}: TIME tail ends with the honest clock step`);
  }
});

test('PER-ENTER GATE: opening bank re-derives live and every loader enter is LEGITIMATE', () => {
  for (const id of routeIds) {
    const route = load(id);
    // Live opening-bank re-derivation (pack 3 shape): rebuilt through the
    // replay path here, never trusted from the recorded field.
    const { bank: liveOpening } = openingBankOf(route, world);
    assert.deepEqual(liveOpening, route.steps[0].bank, `ending ${id}: frozen step-0 bank drifts from the live opening`);
    const verdicts = enterHopVerdicts(null, route.steps);
    const nEnters = route.steps.filter((s) => s.action && s.action.enter !== undefined).length;
    assert.equal(verdicts.length, nEnters, `ending ${id}: one verdict per enter`);
    for (const v of verdicts) {
      assert.equal(v.verdict, 'LEGITIMATE', `ending ${id} step ${v.step}: enter ${v.from}->${v.to} is a teleport — ${v.reason}`);
    }
  }
});

test('TERMINAL GATE: no frozen route reaches its ending by an unjustified loader enter', () => {
  let audited = 0;
  for (const id of routeIds) {
    const route = load(id);
    const last = route.steps[route.steps.length - 1];
    if (last.action.enter === undefined) continue; // walk terminals not audited here
    audited += 1;
    const prev = route.steps[route.steps.length - 2].bank;
    assert.ok(terminalGateOk(route.site.scene, route.site.funcChunk, [prev, last.bank]),
      `ending ${id}: terminal step is {enter:${last.action.enter}} but no static cond ref into scene ${route.site.scene} F${route.site.funcChunk} is satisfied by the final banks — a bare teleport`);
  }
  assert.equal(audited, 12, 'exactly the 12 enter-terminal routes are audited (11,12,14,15,20,21,23,24,25,26,28,29)');
});

test('NEGATIVE BITE: a forged {enter:5} teleport with VM-true banks passes the replay steps but BOTH gates REJECT it', () => {
  // The forgery: opening + a single hand-edited loader hop straight to scene
  // 5 (ending 0's site), with banks recorded FROM THE LIVE VM — self-consistent
  // by construction, exactly what a hand-edited teleport would carry. The
  // forged picks [0,...] answer the opening select the way the frozen routes do.
  const forgedPicks = [0, 0, 0, 0];
  const opener = openingBankOf({ picks: [...forgedPicks] }, world);
  const forger = newSession(world);
  forger.loadMap(0);
  drainToIdle(forger, [...forgedPicks]);
  forger.loadMap(5);
  const endState = drainToIdle(forger, [...forgedPicks]);
  assert.equal(endState, 'idle', 'the forged hop drains cleanly in-engine (nothing refuses loadMap)');
  const forged = [
    { action: { opening: true }, bank: opener.bank },
    { action: { enter: 5 }, bank: bankView(forger), beforeMap: 0 },
  ];
  // 1. The current replay's step checks ACCEPT the forgery (the hole).
  const live = replayStepsAccept(forged, world, [...forgedPicks]);
  assert.notEqual(live.wait, 'gameover', 'the forgery reaches no ending — yet every step check accepts it');
  assert.equal((live.profile.endings[0 >> 3] >>> (0 & 7)) & 1, 0, 'ending-0 profile bit unset: fabrication, not play');
  // 2. The per-enter gate REJECTS it (R1: first locomotion, zero prior transitions).
  const verdicts = enterHopVerdicts(null, forged);
  assert.equal(verdicts.length, 1, 'one verdict for the one forged enter');
  assert.equal(verdicts[0].verdict, 'ILLEGITIMATE', 'the per-enter gate must reject the forged teleport');
  assert.match(verdicts[0].reason, /R1 walk-first violated/, 'rejected for the walk-first reason');
  // 3. The terminal gate REJECTS it too (no static cond ref into 5/F3 holds
  // under the opening banks — the real route needs 58 setup steps first).
  assert.equal(terminalGateOk(5, 3, [forged[0].bank, forged[1].bank]), false,
    'the terminal gate must reject a bare {enter:5} under opening banks');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-saves-profile.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-saves-profile", async () => {
/** RoP2 profile SAVE ROUND-TRIP — the session-owned option state (vm-rop2.js).
 *
 * Proves the RoP1-5-vs-RoP2-7 defect stays fixed at the exact failing seam:
 * `saveProfile` -> `persistRoP2Profile` -> `session.exportProfile()` must
 * yield SEVEN options + the 4-byte bank `encodeOptionSave` requires, the
 * bytes decode back to the same values, and a continue (adapter loadProfile
 * -> session importRoP2Profile) restores them. RoP1's 5-option shape is
 * pinned unchanged (shared profile.js/vm.js are never touched by this job).
 */


function freshRoP2() {
  return new Rop2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

/* ------------------------------------------------------- export shape ---- */

test('RoP2 session exports SEVEN options + 4-byte bank (OptMenu_saveFile @0x466b0 cmp r3,#7)', () => {
  const session = freshRoP2();
  // 8-byte _iOptionSel RAM mirror boots at OptMenu_setFirst @0x4681c defaults.
  assert.deepEqual(session.getRoP2Options(), [1, 1, 1, 4, 0, 1, 0, 0]);
  const exported = session.exportProfile();
  assert.deepEqual(exported.options, [1, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(exported.endings, [0, 0, 0, 0]);
  // The exact seam that threw RangeError `got 5` now encodes cleanly.
  const bytes = encodeOptionSave(exported);
  assert.equal(bytes.length, OPTION_SAVE_BYTES);
});

/* -------------------------------------------------- encode -> decode ----- */

test('saved profile encodes to the 12-byte "sob" and decodes back identically', () => {
  const session = freshRoP2();
  session.setRoP2Options([0, 0, 1, 2, 1, 0, 1, 0]);
  const exported = { ...session.exportProfile(), endings: [1, 0, 4, 0] };
  const bytes = encodeOptionSave(exported);
  assert.deepEqual(Array.from(bytes.subarray(0, 7)), [0, 0, 1, 2, 1, 0, 1]);
  assert.deepEqual(Array.from(bytes.subarray(7, 11)), [1, 0, 4, 0]);
  assert.equal(bytes[11], 0); // _iDidAgreeSmsCnt: EXCLUDED consent, always 0
  const decoded = decodeOptionSave(bytes);
  assert.deepEqual(decoded.options, exported.options);
  assert.deepEqual(decoded.endings, exported.endings);
  assert.equal(decoded.smsAgreeCount, 0);
});

/* ------------------------------------------------- continue restores ---- */

test('continue restores options + endings into a fresh session (importRoP2Profile)', () => {
  const session = freshRoP2();
  session.setRoP2Options([0, 0, 1, 2, 1, 0, 1, 0]);
  const saved = { ...session.exportProfile(), endings: [1, 0, 4, 0] }; // bits 0 + 18
  const bytes = encodeOptionSave(saved);
  const decoded = decodeOptionSave(bytes);

  const next = freshRoP2();
  next.setRoP2Options([1, 1, 1, 4, 0, 1, 0, 0]);
  const installed = next.importRoP2Profile(decoded);
  assert.deepEqual(installed.options, [0, 0, 1, 2, 1, 0, 1]);
  assert.deepEqual(next.getRoP2Options(), [0, 0, 1, 2, 1, 0, 1, 0]); // row 7 RAM-only stays 0
  assert.equal(next.hasEnding(0), true);
  assert.equal(next.hasEnding(18), true);
  assert.equal(next.hasEnding(7), false);
  // [round-2 item 7] The read REPLACES the bank: OptMenu_ReadFile copies the
  // 4 stored bytes over _switchEnd (`mov r2,#4; add r1,r4,#7; ldr r0,
  // _switchEnd; bl memcpy` @0x46928-0x46938) — a RAM-only unlock absent
  // from the file does not survive (was a bits-on merge).
  const older = freshRoP2();
  older.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 70, operands: Uint8Array.from([5]), offset: 0 });
  const replaced = older.importRoP2Profile(decoded);
  assert.equal(older.hasEnding(5), false, 'memcpy replaces: RAM-only ending 5 is gone');
  assert.equal(older.hasEnding(0), true);
  assert.deepEqual(older.exportProfile().endings, [1, 0, 4, 0], 'bank == the stored 4 bytes');
  assert.deepEqual(replaced.endingsRemoved, [5]);
});

test('corrupt persisted options fail closed (never silently stored)', () => {
  const session = freshRoP2();
  assert.throws(() => session.importRoP2Profile({ options: [0, 0, 1, 9, 1, 0, 1], endings: [0, 0, 0, 0] }), /outside/);
  assert.throws(() => session.importRoP2Profile({ options: [1, 1, 1, 4, 0], endings: [0, 0, 0] }), /SEVEN/);
  assert.deepEqual(session.getRoP2Options(), [1, 1, 1, 4, 0, 1, 0, 0], 'a rejected import mutates nothing');
});

/* ------------------------------------------- adapter save/continue ----- */

test('saves-adapter saveProfile -> loadProfile -> import round trip (the menu save seam)', () => {
  const session = freshRoP2();
  session.setRoP2Options([0, 1, 0, 3, 1, 1, 0, 0]);
  const published = {};
  const storage = fakeStorage();
  const adapter = createRoP2SavesAdapter({
    storage,
    publish: (k, v) => { published[k] = String(v); },
    session: { saveProfileState: () => session.exportProfile() },
  });
  assert.equal(adapter.saveProfile(), true, 'the save-row write succeeds');
  assert.equal(published.rop2SaveError, undefined, `no save error (got ${published.rop2SaveError})`);
  assert.deepEqual(published.rop2SaveProfile, '0,0,0,0');

  const loaded = adapter.loadProfile();
  assert.equal(loaded.via, 'profile');
  const next = freshRoP2();
  next.importRoP2Profile(loaded);
  assert.deepEqual(next.getRoP2Options(), [0, 1, 0, 3, 1, 1, 0, 0]);
});

/* ---------------------------------------------- RoP1 format pinned ------ */

test('RoP1 profile/save shape is untouched: 5 options, 3-byte bank', () => {
  assert.equal(DEFAULT_OPTIONS.length, 5);
  assert.deepEqual(createProfile().options, [...DEFAULT_OPTIONS]);
  const rop1 = new GameSession({ maps: [], sprites: [] });
  assert.equal(rop1.exportProfile().options.length, 5);
  assert.equal(rop1.exportProfile().endings.length, 3);
  // The codec still fails closed on the RoP1 shape (no silent widening).
  assert.throws(() => encodeOptionSave({ options: [1, 1, 1, 4, 0], endings: [0, 0, 0] }), /SEVEN/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-situ-shared-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-situ-shared-clock", async () => {
/** S21-20 — the situation badge reads the shared MainFrame counter.
 *
 * NATIVE: MainFrame_Process @0x5bf9c loads MainFrame[0], compares it with
 * 1000, stores old+1 and rewrites 0 when old > 1000 (0x5bfa4-0x5bfc8).
 * GameFrame_checkSitu @0x4356c mode 2 calls MainFrame_Get (0x435d0) and
 * advances the u8 dot counter only when `counter & 7 == 0`
 * (0x435d4-0x435e4). drawUIBack paints `dotCounter & 3` dots.
 *
 * The test boots the shipped scene 19 (its entry function 0 enables the room
 * badge with opcode 77 [29,1]) and drives the production idle frame pair:
 * session.tick(50) (MainFrame_Process) then boot.tickGameFrameSitu().
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootScene19() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(19);
  for (let n = 0; n < 4000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, null);
  // Nine idle frames finish the badge slide into mode 2 (dots 0).
  for (let i = 0; i < 12; i += 1) { s.tick(50); boot.tickGameFrameSitu(); }
  assert.equal(boot.situState().mode, 2);
  assert.equal(boot.situState().dots, 0);
  return { boot, s };
}

test('S21-20 situation dots advance on the 1001 -> 0 MainFrame wrap frame', async () => {
  const { boot, s } = await bootScene19();
  // Frame head: old 1001 > 1000 resets the shared word to 0 (@0x5bfc0-8);
  // checkSitu then sees counter 0 and advances the dots (@0x435d4-e4).
  s.gameFrameCount = 1001;
  s.tick(50);
  assert.equal(s.gameFrameCount, 0, 'MainFrame_Process wrap 1001 -> 0');
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().dots, 1, 'counter 0 & 7 == 0 advances the shared-clock dots');
  // A private badge clock would now sit at 13 and stay silent on this frame.
  s.gameFrameCount = 7;
  s.tick(50); // 7 -> 8
  assert.equal(s.gameFrameCount, 8);
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().dots, 2, 'the shared counter still drives the 8-frame cadence');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-sky-load-gate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-sky-load-gate", async () => {
/** S21-24 — in-scene image phases must not advance while their art loads.
 *
 * NATIVE EventMgr_loadSkyImg @0x3e288 calls GM_LoadImage for sky0 (0x3e330)
 * and sky1 (0x3e2e0) before setting loaded=1/phase=0/counter=0 at
 * 0x3e2fc-0x3e318. EventMgr_drawSkyImg @0x3c1b0 paints the current phase and
 * only then increments the counter at 0x3c23c (signed comparisons at
 * 0x3c260/0x3c298 yield 20 phase-0 frames, one phase-1 frame, 20 phase-2
 * frames). A successful cold load therefore cannot be followed by phase
 * advancement without its blits: the guest is synchronous.
 *
 * The test boots the shipped scene 116 entry (unconditional function 0,
 * opcode 25(1) at byte 207), holds the two i/IMG_SKY PNGs unresolved, and
 * drives the production P2HL-1 gate (boot.primeFrameArt / isScenePaintPending)
 * exactly as the app pump does: no VM slice while the gate is closed.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootDeferredSky() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const skySrcs = new Set(manifestJson.records
    .filter((r) => r.name === 'i/IMG_SKY_0' || r.name === 'i/IMG_SKY_1')
    .flatMap((r) => (r.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src)));
  const held = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src, format) {
      if (skySrcs.has(src)) {
        const p = new Promise((resolve) => { held.push({ src, resolve }); });
        renderer.cache.set(src, p);
        return p;
      }
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(116);
  return { boot, s, held };
}

test('S21-24 the sky phase cannot advance while its two images are pending', () => withStrictOriginalPolicyAsync(async () => {
  const { boot, s, held } = await bootDeferredSky();
  // Settle the scene-id half of the P2HL-1 gate first (the room background).
  await boot.renderRoom({ gameFrame: true });
  assert.equal(boot.isScenePaintPending(), false, 'the freshly loaded scene is painted');
  // Run the entry until opcode 25 activates the sky (dialogue lines are paged).
  for (let n = 0; n < 4000 && (s.sky?.loaded ?? 0) === 0; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.sky.loaded, 1, 'scene 116 entry reaches opcode 25(1)');
  boot.primeFrameArt?.(); // the host starts the phase's images after the tick
  assert.equal(boot.isScenePaintPending(), true, 'the sky image load keeps the loader owner');
  const phase = s.sky.phase;
  for (let i = 0; i < 20; i += 1) {
    if (boot.isScenePaintPending()) continue; // the app pump runs NO slice
    s.tick(50);
    boot.primeFrameArt?.();
  }
  assert.equal(s.sky.phase, phase, 'no sky frame advances while the PNGs are unresolved');
  assert.ok(held.length >= 1, 'the two i/IMG_SKY requests are in flight');
  for (const p of held) p.resolve({ __id: p.src, width: 200, height: 370, px: new Uint8ClampedArray(200 * 370 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boot.isScenePaintPending(), false, 'the gate opens when the images resolve');
  const phases = [];
  // The activation frame's own paint (the repaint queued by the activating slice).
  phases.push((await boot.renderRoom({ gameFrame: true })).sky.phase);
  for (let i = 0; i < 40; i += 1) {
    s.tick(50);
    boot.primeFrameArt?.();
    const paint = await boot.renderRoom({ gameFrame: true });
    assert.ok(paint.order.includes('sky'), 'every transition frame paints its sky blits');
    phases.push(paint.sky.phase);
  }
  assert.deepEqual(
    phases.filter((p) => p === 0).length + ',' + phases.filter((p) => p === 1).length + ',' + phases.filter((p) => p === 2).length,
    '20,1,20',
    'EventMgr_drawSkyImg: 20 phase0 + one phase1 (height 370 vs lcd 400, hold -30) + 20 phase2',
  );
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-sky-ok-delay.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-sky-ok-delay", async () => {
/** S04-02 — OK/tap must not cut an op10 delay while the op25 sky is loaded.
 *
 * NATIVE EventMgr_KeyPressed @0x3d29c:
 *   - key head gate @0x3d2d0-0x3d358: [ev+0x4e0] (sky loaded) != 0 and
 *     [ev+0x4e1] (phase) <= 2 -> return, so phases 0-2 swallow EVERY key;
 *   - menu OK arm: MenuFrame_isOkKey @0x6132c accepts -5/0x35, then
 *     @0x3d3f8 `ldr r3,[ev,#4]` (a running op10 delay), `cmp #0; ble ret`;
 *     @0x3d404 `ldrb r3,[ev,#0x4e0]; cmp #0; bne ret` — the delay counter is
 *     zeroed (`str r3,[ev,#4]` @0x3d410) ONLY when the sky flag is 0.
 * A tap posts the same OK (EventMgr_checkTouchPoint @0x39b74), so every host
 * arm funnels into `Rop2GameSession.cutDelay()`.
 *
 * The port used to zero the delay unconditionally; the VM now refuses while
 * `rop2SkyIgnoresHash(this.sky)` (the same loaded flag the '#' arm uses).
 */


const op = (opcode, operands = []) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });

function sessionWith(instructions) {
  const s = new Rop2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  s.funcQueue = [{ id: 0, pc: 0, instructions }];
  s.pump();
  return s;
}

test('rop2 op10 delay: OK/tap does not cut it while the op25 sky is loaded (S04-02 @0x3d404)', () => {
  // Control: no sky loaded -> the OK arm zeroes the delay (@0x3d3f8-0x3d410).
  const plain = sessionWith([op(10, [40])]);
  assert.equal(plain.wait, 'delay');
  assert.equal(plain.delayTicks, 40);
  plain.cutDelay();
  assert.equal(plain.delayTicks, 0, 'no sky: the OK arm clears [ev+4]');

  // Real arm: op25(1) loads the sky (EventMgr_loadSkyImg @0x3e288); its four
  // phase walk holds the script until phase 3, then op10 runs while the flag
  // [ev+0x4e0] is still 1.
  const s = sessionWith([op(25, [1]), op(10, [30]), op(25, [0]), op(10, [40])]);
  assert.equal(s.wait, 'screenFx', 'op25(1) parks on the sky walk');
  assert.equal(s.sky.loaded, 1);
  let guard = 0;
  while (s.wait !== 'delay' && guard < 2000) {
    s.tick(50);
    guard += 1;
  }
  assert.equal(s.wait, 'delay', 'the script resumes into op10 after the walk');
  assert.equal(s.sky.loaded, 1, '[ev+0x4e0] stays set until op25(0)');
  assert.equal(s.sky.phase, 3, '[ev+0x4e1] terminal phase');
  assert.equal(s.delayTicks, 30);

  // Phase 3: the OK arm refuses (@0x3d404) — a tap or OK key leaves [ev+4].
  s.cutDelay();
  assert.equal(s.delayTicks, 30, 'sky loaded: the delay is not cut');
  // ... and the delay keeps running one count per event frame (tickMovie
  // case 10 @0x3df9c: `ldr r2,[ev,#4]; sub r2,#1`).
  s.tick(50);
  assert.equal(s.delayTicks, 29, 'the scripted delay still runs down');

  // op25(0) -> EventMgr_freeSkyImg clears the flag; the next op10 is cuttable.
  let guard2 = 0;
  while (!(s.wait === 'delay' && s.sky.loaded === 0) && guard2 < 2000) {
    s.tick(50);
    guard2 += 1;
  }
  assert.equal(s.wait, 'delay', 'second op10 delay reached');
  assert.equal(s.sky.loaded, 0, 'op25(0) cleared [ev+0x4e0]');
  assert.equal(s.delayTicks, 40);
  s.cutDelay();
  assert.equal(s.delayTicks, 0, 'sky freed: the OK arm cuts the delay again');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-timer-preload.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-timer-preload", async () => {
/** S21-23 — the chapter timer's digit strip is acquired before it runs.
 *
 * NATIVE GameFrame_TimerOn @0x43174 stores the duration at 0x43184 and the
 * wall-clock anchor at 0x43198, then tail-calls GM_LoadImage @0x4c18c for
 * i/IMG_TIMER at 0x431c0. GameFrame_drawTimer @0x45108 requires that loaded
 * handle (0x45140) and a nonzero duration (0x4514c) before drawing the eight
 * countdown cells. The caller cannot resume before the successful decode
 * returns, so no interactive frame runs with an absent timer HUD.
 *
 * The browser port loads i/IMG_TIMER on demand in the HUD painter. The test
 * creates the production boot with that PNG held unresolved and asserts the
 * boot (before any gameplay) already requested it; the host painter then hits
 * the same renderer-cache entry.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S21-23 boot requests i/IMG_TIMER before the first chapter timer can run', async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const record = manifestJson.records.find((r) => r.name === 'i/IMG_TIMER');
  assert.ok(record, 'shipped i/IMG_TIMER record');
  const timerSrcs = new Set((record.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src));
  assert.equal(timerSrcs.size > 0, true);
  const held = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src, format) {
      if (timerSrcs.has(src)) {
        const p = new Promise((resolve) => { held.push({ src, resolve }); });
        renderer.cache.set(src, p);
        return p;
      }
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  assert.equal(held.length, 1, 'GameFrame_TimerOn @0x431c0 equivalent load started at boot');
  assert.equal(boot.frameArtPending(), 1, 'the digit strip is an outstanding render resource');
  for (const p of held) p.resolve({ __id: p.src, width: 99, height: 13, px: new Uint8ClampedArray(99 * 13 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boot.frameArtPending(), 0, 'the strip is resident before scene 24 can activate the timer');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-title-geometry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-title-geometry", async () => {
/** Pack-2 title geometry: the native multi-part rule and the live-LCD re-anchor.
 *
 *  Report 1 (menu sway): the selected row sits ~22 px left of the unselected
 *  word. Re-derived from the binary, this is AUTHENTIC, not a port defect:
 *  every menu-row part is a WIDE 9-byte part at scale 100/100, angle 0, so
 *  SP_drawSprite @0x71fc4 routes it through DM_DrawEffect @0x3662c ->
 *  GM_DrawEffectClip @0x4bcc0 -> GM_DrawImageBlendingRotateClip @0x4b244 ->
 *  GM_CalcAnchorR @0x4adc8, whose angle-0 path (0x4adf4-0x4ae28) tests anchor
 *  bits 8/0x20/1/4 only. Anchor 0x12 has none of them, so x/y pass through
 *  UNCHANGED: each part draws TOP-LEFT at (origin + s8 offset), the centre
 *  anchor is ignored. The selected glyphs (offsets -26..+23) therefore
 *  assemble left of the unselected strip (offset ~0) from the SAME row
 *  origin — on the phone too. Narrow parts differ: DM_DrawImage @0x34520
 *  hardcodes flip 0x10 and the shared blitter centres via GM_CalcAnchor
 *  @0x4ad64 (x -= w>>1, y -= h>>1).
 *
 *  Report 2 (tall-canvas spread): DM_Initialize @0x37de8 writes the _lcdG
 *  words (W +0x4c, H +0x4e, CX=W>>1 +0x48, CY=H>>1 +0x4a) from the live
 *  surface once, and Title_Render @0x3863c / MenuFrame_Render @0x63e24 /
 *  MenuFrame_drawBack @0x639f8 re-read them every frame — pure re-anchor,
 *  no scaling, no letterbox. The port's describes implement the same rule
 *  through {lcdW, lcdH}; the host adapter threads the live canvas words
 *  (reference instance stays on the canonical path).
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));

function payloadBytes(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16));
}
function payloadRec(name) {
  return parseSpriteRecord(payloadBytes(name), name);
}
function containerDims(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height };
  });
}
function containerStubs(name) {
  return containerDims(name).map((d) => ({ ...d, px: new Uint8ClampedArray(d.width * d.height * 4) }));
}

const MAIN = payloadRec('s/SPR_MAIN');
const MAIN_DIMS = containerDims('i/IMG_MAIN');
const SEL = ROP2_MAIN_MENU_MOTION.selectedStatic; // base 1
const UNSEL = ROP2_MAIN_MENU_MOTION.unselectedStatic; // base 3

test('geometry fixtures are the shipped bytes (s/SPR_MAIN 18627 B + sha256, i/IMG_MAIN 119 children)', () => {
  const bytes = payloadBytes('s/SPR_MAIN');
  assert.equal(bytes.length, 18627);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), '11b17c199d7061ae874bda46a5aeaaac72708e0ebd67754a4f7261d387700776');
  assert.equal(MAIN.actions.length, 40);
  assert.equal(MAIN_DIMS.length, 119);
  assert.deepEqual([MAIN_DIMS[37].width, MAIN_DIMS[37].height], [52, 14]);
});

test('menu statics ride the native CalcAnchorR path: every part is wide 100/100 angle-0 image-slot-0', () => {
  for (let row = 0; row < 6; row += 1) {
    for (const base of [SEL, UNSEL]) {
      const action = ROP2_MAIN_MENU_MOTION.actionFor(row, base);
      const cells = MAIN.actions[action].dirs[0].cells;
      assert.equal(cells.length, 1, `row ${row} base ${base}: single static cell`);
      for (const p of cells[0].parts) {
        if (p.skip) continue;
        assert.equal(p.wide, true, `row ${row} base ${base}: wide part`);
        assert.equal(p.image, 0, `row ${row} base ${base}: image slot 0`);
        assert.equal(p.param, 25, `row ${row} base ${base}: scaleX 25<<2 = 100`);
        assert.equal(p.p5, 25, `row ${row} base ${base}: scaleY 25<<2 = 100`);
        assert.equal(p.p6, 0, `row ${row} base ${base}: angle 0<<1 = 0`);
      }
    }
  }
});

test('menu statics draw centered at (origin + s8 offset - foot/2): native leaf clips shift by w>>1, h>>1 for 0x12', () => {
  for (let row = 0; row < 6; row += 1) {
    const { x: ox, y: oy } = ROP2_MAIN_MENU_ROWS[row].origin;
    for (const base of [SEL, UNSEL]) {
      const action = ROP2_MAIN_MENU_MOTION.actionFor(row, base);
      const frame = drawSpriteCell(MAIN, [{ children: MAIN_DIMS }], { action, dir: 0, cell: 0, x: ox, y: oy, flags: 0x12 });
      assert.ok(frame.parts.length > 0, `row ${row} base ${base}: draws`);
      const parsed = MAIN.actions[action].dirs[0].cells[0].parts.filter((p) => !p.skip);
      assert.equal(frame.parts.length, parsed.length);
      frame.parts.forEach((part, i) => {
        assert.equal(part.op, 'drawEffect', `row ${row} base ${base} part ${i}: wide op`);
        // Native leaf GM_DrawImageMirrorClip565 calls GM_CalcAnchor @0x4ad64 with anchor 0x12:
        // shifts x -= footW >> 1, y -= footH >> 1.
        assert.equal(part.left, ox + parsed[i].x - (part.width >> 1), `row ${row} base ${base} part ${i}: left`);
        assert.equal(part.top, oy + parsed[i].y - (part.height >> 1), `row ${row} base ${base} part ${i}: top`);
      });
    }
  }
});

// Native-authentic composite boxes (centered footprint unions, inclusive R/B):
const NATIVE_UNIONS = [
  { sel: [92, 134, 151, 151], unsel: [95, 136, 148, 151] }, // row 0
  { sel: [75, 156, 131, 171], unsel: [79, 158, 130, 171] }, // row 1
  { sel: [100, 177, 143, 192], unsel: [102, 178, 141, 191] }, // row 2
  { sel: [94, 195, 150, 211], unsel: [99, 198, 147, 212] }, // row 3
  { sel: [70, 215, 131, 232], unsel: [70, 219, 133, 233] }, // row 4
  { sel: [89, 238, 148, 255], unsel: [92, 239, 145, 254] }, // row 5
];

test('menu statics composite where the native puts them (selected left of unselected, per-row boxes)', () => {
  const unionOf = (frame) => {
    let L = Infinity; let T = Infinity; let R = -Infinity; let B = -Infinity;
    for (const p of frame.parts) {
      L = Math.min(L, p.left); T = Math.min(T, p.top);
      R = Math.max(R, p.left + p.width - 1); B = Math.max(B, p.top + p.height - 1);
    }
    return [L, T, R, B];
  };
  for (let row = 0; row < 6; row += 1) {
    const { x: ox, y: oy } = ROP2_MAIN_MENU_ROWS[row].origin;
    const sel = drawSpriteCell(MAIN, [{ children: MAIN_DIMS }],
      { action: ROP2_MAIN_MENU_MOTION.actionFor(row, SEL), dir: 0, cell: 0, x: ox, y: oy, flags: 0x12 });
    const unsel = drawSpriteCell(MAIN, [{ children: MAIN_DIMS }],
      { action: ROP2_MAIN_MENU_MOTION.actionFor(row, UNSEL), dir: 0, cell: 0, x: ox, y: oy, flags: 0x12 });
    assert.deepEqual(unionOf(sel), NATIVE_UNIONS[row].sel, `row ${row}: selected union`);
    assert.deepEqual(unionOf(unsel), NATIVE_UNIONS[row].unsel, `row ${row}: unselected union`);
  }
});

test('title/menu/drawBack anchors at the 240x400 reference instance', () => withStrictOriginalPolicy(() => {
  const title = describeRoP2TitleDraw({ mot: 1, cell: 0 });
  assert.deepEqual(title.draws, [
    { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: 1, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 },
    { kind: 'text', text: 'touch the screen', color: '#ff0000', x: 120, y: 332, mode: 'center' },
    { kind: 'image', bank: 'PRESS', child: 0, x: 120, y: 348, anchor: 0x11, alpha: 0xff },
    { kind: 'text', text: 'v.1.0.1', color: '#333333', x: 120, y: 80, mode: 'center' },
    { kind: 'image', bank: 'GRADE', child: 0, x: 240, y: 0, anchor: 0x21, alpha: 0xff },
  ]);
  const menu = describeRoP2MainMenuDraw({
    backdropCell: 0, rowMots: [1, 7, 11, 15, 39, 19], rowCells: [0, 0, 0, 0, 0, 0],
  });
  assert.deepEqual(menu.draws.map((d) => (d.kind === 'sprite' ? [d.sprite, d.action, d.x, d.y] : d.kind)), [
    'clear', ['TITLE', 3, 120, 200],
    ['MAIN', 1, 121, 143], ['MAIN', 7, 105, 164], ['MAIN', 11, 121, 184],
    ['MAIN', 15, 122, 204], ['MAIN', 39, 102, 225], ['MAIN', 19, 118, 246],
  ]);
  const back = describeRoP2MenuFrameBackDraw({ backdropCell: 0 });
  assert.deepEqual(back.draws, [
    { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: 3, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 },
  ]);
}));

test('title/menu/drawBack re-anchor (never scale) at a tall lcd, like the native live _lcdG reads', () => withStrictOriginalPolicy(() => {
  const LCD = { lcdW: 576, lcdH: 960 }; // CX 288, CY 480
  const title = describeRoP2TitleDraw({ mot: 1, cell: 0 }, LCD);
  assert.deepEqual(title.draws, [
    { kind: 'clear', x: 0, y: 0, w: 576, h: 960, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: 1, dir: 0, cell: 0, x: 288, y: 480, flags: 0x12 },
    { kind: 'text', text: 'touch the screen', color: '#ff0000', x: 288, y: 892, mode: 'center' }, // H-68
    { kind: 'image', bank: 'PRESS', child: 0, x: 288, y: 908, anchor: 0x11, alpha: 0xff }, // H-52
    { kind: 'text', text: 'v.1.0.1', color: '#333333', x: 288, y: 80, mode: 'center' }, // literal y
    { kind: 'image', bank: 'GRADE', child: 0, x: 576, y: 0, anchor: 0x21, alpha: 0xff }, // (W,0)
  ]);
  const menu = describeRoP2MainMenuDraw({
    backdropCell: 0, rowMots: [1, 7, 11, 15, 39, 19], rowCells: [0, 0, 0, 0, 0, 0],
  }, LCD);
  assert.deepEqual(menu.draws.map((d) => (d.kind === 'sprite' ? [d.sprite, d.action, d.x, d.y] : d.kind)), [
    'clear', ['TITLE', 3, 288, 480],
    ['MAIN', 1, 289, 423], ['MAIN', 7, 273, 444], ['MAIN', 11, 289, 464],
    ['MAIN', 15, 290, 484], ['MAIN', 39, 270, 505], ['MAIN', 19, 286, 526],
  ]);
  const back = describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, LCD);
  assert.deepEqual(back.draws[1], { kind: 'sprite', sprite: 'TITLE', action: 3, dir: 0, cell: 0, x: 288, y: 480, flags: 0x12 });
}));

function titleHarness({ canvas = null } = {}) {
  const adapter = createRoP2TitleAdapter({
    canvas,
    publish: () => {},
    gameTickMs: 50,
    content: () => null,
    assets: () => null,
    session: {},
  });
  adapter.mount();
  return adapter;
}

test('host: a 240x400 canvas (or none) plans the reference instance (threading is neutral there)', () => {
  for (const canvas of [null, { width: 240, height: 400 }]) {
    const adapter = titleHarness({ canvas });
    assert.equal(adapter.status().phase, 'title');
    const title = adapter.plan();
    assert.deepEqual([title.draws[1].x, title.draws[1].y], [120, 200]);
    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu');
    const menu = adapter.plan();
    assert.deepEqual(menu.draws.filter((d) => d.kind === 'sprite').map((d) => [d.sprite, d.action, d.x, d.y]), [
      ['TITLE', 3, 120, 200],
      ['MAIN', 1, 121, 143], ['MAIN', 7, 105, 164], ['MAIN', 11, 121, 184],
      ['MAIN', 15, 122, 204], ['MAIN', 39, 102, 225], ['MAIN', 19, 118, 246],
    ]);
  }
});

test('host: a tall canvas re-anchors the title/menu plans like the native live _lcdG reads', () => {
  const adapter = titleHarness({ canvas: { width: 576, height: 960 } });
  const title = adapter.plan(); // fresh adapter: intro mot, clear + sprite only (overlays are idle-only)
  assert.deepEqual([title.draws[0].w, title.draws[0].h], [576, 960]);
  assert.deepEqual([title.draws[1].x, title.draws[1].y], [288, 480]);
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const menu = adapter.plan();
  assert.deepEqual(menu.draws.filter((d) => d.kind === 'sprite').map((d) => [d.sprite, d.action, d.x, d.y]), [
    ['TITLE', 3, 288, 480],
    ['MAIN', 1, 289, 423], ['MAIN', 7, 273, 444], ['MAIN', 11, 289, 464],
    ['MAIN', 15, 290, 484], ['MAIN', 39, 270, 505], ['MAIN', 19, 286, 526],
  ]);
});

function paintRecorder(canvas) {
  const seen = [];
  const ctx = {
    canvas,
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
    fillRect(x, y, w, h) { seen.push([x, y, w, h]); },
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
  };
  return { ctx, seen };
}

test('host: the drawBack paint clears the live words (240x400 stays, tall lcd re-anchors)', () => {
  for (const [w, h] of [[240, 400], [576, 960]]) {
    const { ctx, seen } = paintRecorder({ width: w, height: h });
    const adapter = createRoP2TitleAdapter({
      ctx, canvas: ctx.canvas, publish: () => {}, gameTickMs: 50,
      content: () => null,
      assets: () => ({
        banks: {}, sprites: { TITLE: payloadRec('s/SPR_TITLE') }, spriteImages: { TITLE: containerStubs('i/IMG_TITLE') },
      }),
      session: {},
    });
    adapter.mount();
    assert.equal(adapter.paintMenuFrameBack(), true);
    assert.deepEqual(seen[0], [0, 0, w, h], `drawBack clear at ${w}x${h}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-title-menuframe-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-title-menuframe-order", async () => {
/** S21-14 / S21-16 — title and main-menu frames draw before advancing.
 *
 * NATIVE Title_Render @0x3863c:
 *   0x386cc bl SP_drawSprite            (draws the current signed cell)
 *   0x386d4 strb r0,[r6,#0x40]          (stores the cell the draw returned)
 *   0x38718 tst r3,#1 / 0x3871c bne     (only even MainFrame counters)
 *   0x38730 add r0,r0,#1 / strb         (advance after the draw)
 *   0x38754-0x38764 signed max compare  (intro 19 -> changeSprMot(1) @0x387f4)
 * Frames 1..6 therefore present intro cells 0,0,1,1,2,2 and frame 40 still
 * presents intro cell 19 before the idle handoff is committed.
 *
 * NATIVE MenuFrame_Process @0x611b4 increments the selected-row countdown and
 * starts pulse motion 2 at 30 (@0x611c0-0x611e4). MenuFrame_Render @0x63eec
 * draws each row's current cell, @0x63ef0 stores drawn+1, and on the last
 * pulse cell @0x63f80-0x63f9c switches to static motion 1 and zeroes the
 * countdown in that same render. Pulses therefore start on frames 30,65,100.
 *
 * The test drives the production title/menu adapter (tick -> plan); plan()
 * is the exact per-frame draw description the painter consumes.
 */

function menuAdapter() {
  const a = createRoP2TitleAdapter({});
  a.mount();
  assert.equal(a.status().phase, 'title');
  a.handlePointer(120, 200); // Title_KeyPressed: intro -> idle
  a.handlePointer(120, 200); // idle -> exit
  a.handlePointer(120, 200); // exit -> stages LoadFrame_setLoadWhat(5)
  a.tick(50); // LoadFrame_Process(5) -> MenuFrame_OnMsgOpen + 1st MenuFrame_Render
  assert.equal(a.status().phase, 'menu');
  return a;
}

test('S21-14 title presents the pre-increment cell and the intro/exit handoff one frame late', () => {
  const a = createRoP2TitleAdapter({});
  a.mount();
  const cells = [];
  for (let i = 0; i < 6; i += 1) { a.tick(50); cells.push(a.plan().cell); }
  assert.deepEqual(cells, [0, 0, 1, 1, 2, 2], 'Title_Render draws, then increments on even MainFrame counters');
  // Advance to the intro overrun frame (40): the draw still presents cell 19.
  for (let i = 6; i < 40; i += 1) a.tick(50);
  const frame40 = a.plan();
  assert.equal(frame40.mot, 0, 'frame 40 still presents the intro motion');
  assert.equal(frame40.cell, 19, 'the last intro cell is drawn before changeSprMot(1) @0x387f4');
  a.tick(50);
  const frame41 = a.plan();
  assert.equal(frame41.mot, 1, 'frame 41 presents idle motion 1');
  assert.equal(frame41.cell, 0, 'first idle cell is 0');
});

test('S21-16 the main-menu pulse countdown restarts on the frame that paints cell 5', () => {
  const a = menuAdapter();
  const starts = [];
  for (let frame = 1; frame <= 120; frame += 1) {
    a.tick(50);
    const plan = a.plan();
    const row0 = plan.draws.find((d) => d.sprite === 'MAIN');
    if (row0.action % 4 === 2 && row0.cell === 0) starts.push(frame);
  }
  assert.deepEqual(starts, [30, 65, 100], 'pulses start on 30, 65, 100 (30-frame countdown from the cell-5 render)');
});

test('S21-16 an inert key or tap mid-pulse keeps the drawn cell (MenuFrame_KeyPressed @0x63980)', () => {
  const a = menuAdapter();
  // Frame 35 paints the last pulse cell (action 2 cell 5); the live Process
  // state has already switched back to static action 1 cell 0 for frame 36.
  for (let frame = 1; frame <= 35; frame += 1) a.tick(50);
  const row0 = (plan) => plan.draws.find((d) => d.sprite === 'MAIN');
  let drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [2, 5], 'frame 35 paints the pulse cell 5');
  // '#' is not one of the native codes MenuFrame_KeyPressed acts on (only
  // -1/-2/-5/'2'/'5'/'8'); it must leave the current draw untouched.
  assert.equal(a.handleKey('#'), 'none');
  drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [2, 5], 'the inert key does not cut the last pulse cell');
  // A tap in empty screen space is likewise inert.
  assert.equal(a.handlePointer(0, 0), 'none');
  drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [2, 5], 'the inert tap keeps the snapshot too');
  // One real frame later the Process-side transition is presented.
  a.tick(50);
  drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [1, 0], 'the next frame paints the static state');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-udada-phase-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-udada-phase-repaint", async () => {
/** S21-26 — every udada flash phase is a base-room repaint boundary.
 *
 * NATIVE Map_setUdada @0x5df20 (non-skip arm 0x5df34-0x5df5c) sets
 * [camera+0x3d]=0 and stages effect sprite 2; Map_drawMap @0x5f0a8 tail
 * 0x5f9b0 reads the signed phase and paints: phases 1/2 mode 14 colour
 * 0x16585f (0x5faac), phase 4 mode 1 colour 0x300e04 (0x5fa7c), phase 5 mode
 * 2 colour 0x004b55 (0x5f9e8). The draw precedes the increment at 0x5fa28;
 * phase 6 advances to 7 -> -1 and frees sprite 2 at 0x5fa64-0x5fa78.
 * EventMgr_Render @0x3fbb8 calls Map_drawMap on every non-skip frame, so
 * each phase (including the colourless clearing ones 3 and 6) repaints the
 * room.
 *
 * The test boots the shipped scene 43 entry (unconditional function 0,
 * opcode 63 at byte 133 after its dialogue) and uses the production frame
 * seam advanceRoomTick(), whose true verdict is the host's repaint request.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootToUdada() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(43);
  for (let n = 0; n < 6000 && s.wait !== 'udada'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, 'udada', 'scene 43 function 0 reaches its opcode 63 flash');
  return { boot, s };
}

test('S21-26 all six no-skip udada phases request a room repaint', async () => {
  const { boot, s } = await bootToUdada();
  await boot.renderRoom({ gameFrame: true }); // the entry frame's completed paint
  const phases = [];
  for (let i = 0; i < 6; i += 1) {
    s.tick(50); // MainFrame tick: stepUdada stores the phase this frame draws
    const drawn = s.camFx.udadaDrawn;
    const advanced = boot.advanceRoomTick();
    const paint = await boot.renderRoom({ gameFrame: true });
    phases.push({ drawn, advanced, overlays: paint.camFx.overlays });
  }
  assert.deepEqual(phases.map((p) => p.drawn), [1, 2, 3, 4, 5, 6], 'phases 1..6 are drawn before the counter ends at -1');
  assert.deepEqual(phases.map((p) => p.advanced), [true, true, true, true, true, true],
    'every udada phase (colourless 3/6 included) repaints the base room');
  assert.deepEqual(phases.map((p) => p.overlays.includes('udada')),
    [true, true, false, true, true, false],
    'mode14 cyan on 1/2, mode1 dark-red on 4, mode2 teal on 5; 3/6 clear the fill');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
