/**
 * Pack 1 audit follow-up: cross-job handoff hunks + the eight confirmed
 * findings no batch owned. One test per applied hunk / fixed id.
 *
 * Proof style: functional state/pixel assertions where the surface is a
 * pure/VM seam, and exact source-word assertions where the surface is the
 * host wiring (the same shape the sibling audit suites use).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { GameSession } from '../src/game/vm.js';
import { insertItem } from '../src/game/state.js';
import { INVENTORY_CAPACITY, disassembleItem, disassemblyFor, isRoomIdle, resolveSceneLayout } from '../src/game/player-actions.js';
import { flashlightRadiusFor } from '../src/render/renderer.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import { hfChoiceLineCount, wrapChoiceLabel, createNativeChoice } from '../src/ui/native-choice.js';
import { paintTimerReadout, TIMER_STRIP_DIMS } from '../src/render/native-hud.js';

// ---- Minimal DOM stub so importing src/app.js parks boot silently. ----
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? stubCanvas() : stubElement()),
  querySelector: () => null,
  activeElement: null,
  hidden: false,
  fullscreenElement: null,
  exitFullscreen: () => Promise.resolve(),
  documentElement: { dataset: {}, requestFullscreen: () => Promise.resolve() },
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  addEventListener() {},
  removeEventListener() {},
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {}); // park boot silently

const app = await import('../src/app.js');

const ROOT = new URL('..', import.meta.url);
const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const viewSrc = fs.readFileSync(new URL('../src/minigames/view.js', import.meta.url), 'utf8');
const inputSrc = fs.readFileSync(new URL('../src/minigames/input.js', import.meta.url), 'utf8');
// .analysis/ is gitignored scratch evidence; absent on a clean checkout.
let keypadRec = null;
try { keypadRec = fs.readFileSync(new URL('../.analysis/rop1/keypad-2-8-direction-fix.md', import.meta.url), 'utf8'); } catch (error) {
  if (error?.code !== 'ENOENT') throw error;
}
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
}

/* ================= Part A: J4 render-surface handoff hunks ================= */

test('J4 hunk A: placed sprites use original initial-Y order, not moved Y or definition order', () => {
  assert.ok(appSrc.includes('const ordered = layout.spriteDrawOrder ?? layout.sprites;'),
    'mapSpriteDraws uses the resolver-owned native initial draw order');
  assert.ok(!appSrc.includes('.sort((a, b) => a.y - b.y'),
    'current moved Y is never used to re-sort original nodes');
  const map4 = mapsJson.maps.find((m) => m.id === 4);
  const layout = resolveSceneLayout(map4, { objPos: { '5:2': { x: 222, y: 1 } },
    objShow: {}, spriteMotions: {}, doors: [], zones: [] });
  assert.deepEqual(layout.sprites.map((s) => s.resourceId), [16, 19, 17, 15, 14, 13, 18]);
  assert.deepEqual(layout.spriteDrawOrder.map((s) => s.resourceId), [18, 13, 15, 19, 17, 14, 16],
    'loadResource/addNodes signed-Y order: resource17 must paint after resource15');
  assert.equal(layout.spriteDrawOrder.find((s) => s.index === 2).y, 1, 'current moved coordinate remains intact');
});

test('Approved ROP1-B234 (S18-V03): flashlight radius uses the native 60/59/58/59 ping-pong and survives the counter wrap', () => {
  assert.ok(appSrc.includes("flashlightRadiusFor(GAME_PACK.id === 1 && typeof flashlightPhase === 'number' ? flashlightPhase : gameFrame)"),
    'renderer helper supplies the period-4 radius from the wrap-surviving phase');
  assert.ok(appSrc.includes('let flashlightPhase = 0;'), 'the light phase exists next to the native byte counter');
  assert.ok(!appSrc.includes('radius: 58 + (gameFrame % 3)'), 'old modulo-3 cycle removed');
  assert.equal(flashlightRadiusFor(0), 60);
  assert.equal(flashlightRadiusFor(1), 59);
  assert.equal(flashlightRadiusFor(2), 58);
  assert.equal(flashlightRadiusFor(3), 59);
});

test('J4 hunk C: opcode 54 no longer announces the ending title', () => {
  assert.ok(!appSrc.includes('notify(endingStatusText(catalogs, effect))'),
    'native GameOver_Render 0x3e180 / EndData_getTitle 0x4a82c draw no ending name at unlock');
  // The pure text helper stays exported for the gallery/readers.
  assert.equal(typeof app.endingStatusText, 'function');
});

test('J4 hunk D: title controller is built at state entry (not after drawTitle)', () => {
  const start = appSrc.indexOf('function handoffSplashToTitle');
  assert.ok(start > 0);
  const body = appSrc.slice(start, appSrc.indexOf('\n}', start));
  const buildAt = body.indexOf('buildTitleMenu();');
  const drawAt = body.indexOf('drawTitle(token).then');
  assert.ok(buildAt > 0 && drawAt > 0, 'both call sites present');
  assert.ok(buildAt < drawAt, 'buildTitleMenu precedes drawTitle in the handoff');
});

test('J4 hunk E: room banner carries floor + p/RMFL badge', () => {
  assert.equal(app.roomFloorForMap(0), 5);
  assert.equal(app.roomFloorForMap(6), 5);
  assert.equal(app.roomFloorForMap(7), 4);
  assert.equal(app.roomFloorForMap(33), 1);
  assert.equal(app.roomFloorForMap(34), 0, 'getFloor -> 0 / RMFL0 for 34..99');
  assert.equal(app.roomFloorForMap(70), 0);
  assert.equal(app.roomFloorForMap(100), null, 'maps >99 keep the previous badge');
  assert.ok(appSrc.includes('p/RMFL${floor}'), 'producer resolves the RMFL art');
  assert.ok(appSrc.includes('badgeImage'), 'producer supplies the decoded-art descriptor');
});

/* ================= Part A: J1 host input ================= */

test('J1 hunk: movePlayer/touchMoveTo are gated while cursorVisible is false', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);
  const before = session.snapshot().cursor.y;
  session.movePlayer(0, 1);
  const moved = session.snapshot().cursor.y;
  assert.equal(moved, before + 5, 'ordinary move works');
  session.game.cursorVisible = false;
  const gate = session.movePlayer(0, 1);
  assert.equal(gate.snapshot.cursor.y, moved, 'movePlayer refuses while hidden');
  const touch = session.touchMoveTo(session.game.cursor.x, session.game.cursor.y + 40);
  assert.deepEqual(touch, { moved: false }, 'touchMoveTo refuses while hidden');
});

test('J1 hunk: the minigame view routes keydown/keyup through the controller', () => {
  assert.ok(viewSrc.includes('ctl.routeKeyEvent(event)'), 'keydown routing wired');
  assert.ok(viewSrc.includes('ctl.routeKeyUp(event)'), 'keyup release wired');
});

/* ================= Part A: J2 host audio/timer ================= */

test('J2 hunk: minigame timer paints the decoded i/_IMG_TN strip, not the font', () => {
  assert.ok(viewSrc.includes('assets?.timerStrip'), 'view consumes the decoded strip seam');
  assert.ok(!viewSrc.includes("assets.strip ?? 'i/_IMG_TN'"), 'URL-string arg removed');
  const drawn = [];
  const ctx = {
    drawImage(...args) { drawn.push(args); },
    fillText() { throw new Error('font fallback must not run with a decoded strip'); },
  };
  const strip = { width: TIMER_STRIP_DIMS.w, height: TIMER_STRIP_DIMS.h };
  paintTimerReadout(ctx, strip, 61010);
  assert.equal(drawn.length, 8, 'eight sliced digit sprites');
});

/* ================= Part A: J3 gas game-over seam ================= */

test('J3 seam: a timeout inside a mounted minigame reaches GameOver kind 0', () => {
  // Pack side: the controller produces a timeout result (timeoutGameOver 0).
  const mgSession = createMiniGame(1);
  let t = 0;
  let exited = null;
  const ctl = createMiniGameController(mgSession, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
    onExit: (result) => { exited = result; },
  });
  ctl.confirm(); // dismiss instructions -> active play
  assert.equal(mgSession.snapshot().popup, -1);
  ctl.timeout();
  assert.equal(exited?.outcome, 'timeout');
  assert.equal(exited?.timeoutGameOver, 0);
  ctl.destroy();

  // Core side: resolveMinigame(timeout) raises GameOver kind 0 and bit 110.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);
  session.wait = 'minigame';
  session.pendingRequest = { type: 'minigame', id: 1 };
  const snap = session.resolveMinigame({ id: 1, outcome: 'timeout' });
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(snap.pendingRequest, { type: 'gameover', id: 0 });

  // Host side: the committed app consumes the controller timeout and calls
  // the core resolver.
  // The host never polls the controller clock: expiry is consumed only from a
  // completed drawTimer(1) paint receipt (6facaf80), then routed as a typed timeout.
  assert.ok(!appSrc.includes('mg.controller.timeout()'), 'no host clock poll invents a timeout');
  assert.ok(/function checkMiniRoomExpiry\(\) \{\s*return mg\?\.timerPaintOwner \? consumeMiniTimerPaint\(mg\.timerPaintOwner\) : false;/.test(appSrc),
    'checkMiniRoomExpiry consumes the timeout paint receipt');
  assert.ok(appSrc.includes("onMiniExit({ id: owner.id, outcome: 'timeout' }, owner)"),
    'the consumed receipt exits as a typed timeout');
  assert.ok(appSrc.includes('session.resolveMinigame({ id: result.id, outcome: result.outcome })'),
    'onMiniExit hands the typed result to the core');
  void t;
});

/* ================= Part B: map-effects persistent cover ================= */

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [], sprites: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const synthSession = (maps) => new GameSession({
  mapsJson: { maps },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});
function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

// Pin moved 2026-09-21 (live report: "4층에서 3층으로 가는 구멍" went black for
// good on the deployed aaa4b87). The flag persists WITHIN a map, but every map
// load clears it: loadResource @0x50948 `strb r5,[r2,#0x4c]` zeroes camera+0x4c
// together with +0x42/+0x43/+0x47/+0x4b/+0x4d. 28 shipped transitions do a
// cover-out and then 25(N) into a map that never runs a cover-in (쪽방 4층
// chunk 7 = 45(110,0) 25(15) into 쪽방 3층 is the reported one). Moving this
// back to "persistent cover survives the map change" re-creates that black
// screen on every one of them once the cover-out is skipped.
test('map-effects cover-persistent-covered-flag: skip cover-out sets it, cover-in or a map load clears it', () => {
  // A: op28 title wait, then op45 coverOut (packed 105, speed byte 1).
  const A = synthMap({ id: 900, funcs: ['', '1c2d6901'] });
  const B = synthMap({ id: 901, funcs: ['', ''] }); // map change, no effects
  const C = synthMap({ id: 902, funcs: ['', '2d0502'] }); // op45 coverIn (packed 5)
  const D = synthMap({ id: 903, funcs: ['', '2d6901'] }); // non-skip coverOut
  // E: skipped coverOut then coverIn in the SAME chunk - the in-map clear.
  const E = synthMap({ id: 904, funcs: ['', '1c2d69012d0502'] });
  const s = synthSession([A, B, C, D, E]);

  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'title');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done', 'skip drained the title + coverOut');
  assert.equal(s.snapshot().covered, true, 'Approved ROP1-B346 (S04-V01): skipped coverOut applies the Map_SetEffCoverOut 0x4e90c OUT arm');

  s.loadMap(901);
  assert.equal(s.snapshot().covered, false, 'loadResource 0x50948 zeroes camera+0x4c on every map load');

  s.loadMap(904);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.snapshot().covered, false, 'Map_SetEffCoverIn 0x4e85c clears camera+0x4c inside the map');

  s.loadMap(902);
  assert.equal(s.snapshot().mapEffect.kind, 'coverIn', 'the reveal wipe runs');
  ticksWhile(s, 'mapEffect');
  assert.equal(s.snapshot().covered, false);

  // The non-skip setter leaves the flag alone, but procCamera completion
  // 0x50edc sets it before the following Render (not only under skip).
  s.loadMap(903);
  assert.equal(s.snapshot().covered, false);
  ticksWhile(s, 'mapEffect');
  assert.equal(s.snapshot().covered, true, 'procCamera 0x50edc latches +0x4c on normal CoverOut completion');
});

test('the reported 4F -> 3F hole: skipped 45(110,0) then 25(15) lands in a visible room', () => {
  // 쪽방 4층 chunk 7 carries 45(110,0) 25(15); 쪽방 3층's entry chunks run no
  // cover-in (op 41/45 with an inward code) at all.
  const hole = synthMap({ id: 14, funcs: ['', '1c2d6e00190f'] }); // title wait, coverOut(110,0), 25(15)
  const below = synthMap({ id: 15, funcs: ['', ''] });
  const s = synthSession([hole, below]);
  s.loadMap(14);
  assert.equal(s.snapshot().wait, 'title');
  s.setSkipEvent(true);
  s.tick();
  // Commit f273fda09e: opcode 25 under skip stops at yield before loader reservation
  const step1 = s.snapshot();
  assert.equal(step1.mapId, 14, 'first tick under skip stops at opcode 25 yield');
  assert.equal(step1.wait, 'yield');
  assert.equal(step1.covered, true, 'Approved ROP1-B346 (S04-V01): skipped coverOut applies the Map_SetEffCoverOut 0x4e90c OUT arm');
  assert.equal(step1.pendingMapId, 15);
  assert.equal(step1.skipping, true);
  s.tick();
  // EventMgr retirement installs loader7 without loading or painting.
  // The original map0/map8/map50 owner traces keep the old room through
  // that Render; only the following LoadFrame_Process clears its cover.
  const retired = s.snapshot();
  assert.equal(retired.mapId, 14, 'retirement still belongs to the old 4F room');
  assert.equal(retired.wait, 'loader');
  assert.equal(retired.covered, true, 'Approved ROP1-B346: the outgoing room stays covered through loader reservation');
  assert.deepEqual(retired.pendingLoader, {
    kind: 7, reason: 'event-map', originMapId: 14, targetMapId: 15,
  });
  assert.equal(retired.skipping, false, 'event retirement clears skip, not the pending loader');
  s.tick();
  const snap = s.snapshot();
  assert.equal(snap.mapId, 15, 'the next loader Process enters the 3F room');
  assert.equal(snap.pendingLoader, null);
  assert.equal(snap.wait, null, 'the destination C0 is idle');
  assert.equal(snap.covered, false, 'the map load cleared camera+0x4c - the 3F room is drawn');
  assert.equal(snap.mapEffect, null);
  assert.equal(snap.alpha, -1, 'no screen overlay either');
});

test('map-effects cover-persistent-covered-flag: blind mode 1 sets, mode 0 clears', () => {
  const E = synthMap({ id: 900, funcs: ['', '1c2969'] }); // op28 then blind mode 1 (packed 105)
  const F = synthMap({ id: 901, funcs: ['', '290a'] }); // blind mode 0 (packed 10)
  const s = synthSession([E, F]);
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().covered, true, 'Approved ROP1-B346 (S04-V01): skipped blind-out applies the Map_setBlind 0x4e784 OUT arm');
  s.loadMap(901);
  assert.equal(s.snapshot().covered, false, 'Map_setBlind mode 0 0x4e7cc clears it unconditionally');
});

test('map-effects cover-persistent-covered-flag: the renderer skips the map while covered', () => {
  // The VM publishes the flag and the host forwards it into the map state.
  assert.ok(appSrc.includes('covered: snap.covered === true'),
    'the scene map state carries the persistent cover');
  const rendererSrc = fs.readFileSync(new URL('../src/render/renderer.js', import.meta.url), 'utf8');
  assert.ok(rendererSrc.includes('if (options.covered === true) return;'),
    'paintMap leaves the black clear while covered (drawMap 0x4f7a8)');
});

/* ================= Part B: items-inventory full bag ================= */

test('items-inventory disasm-fullbag-acquisition-count: one frame per declared output', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  assert.ok(disItem >= 0);
  const present = disassemblyFor(catalogs, disItem).outputs.filter((v) => v !== -1);
  assert.ok(present.length >= 2, 'this recipe declares at least two outputs');
  while (session.game.itemSlots.filter((s) => s !== null).length < INVENTORY_CAPACITY) {
    insertItem(session.game, 0);
  }
  session.game.itemSlots[0] = disItem;
  // Approved ROP1-B30 (S11-02, commit c76022307c): disassembly is refused when capacity is insufficient, preserving source
  assert.throws(() => disassembleItem(session, catalogs, 0), /inventory full/);
  assert.equal(session.game.itemSlots[0], disItem, 'source item is preserved');
});

/* ================= Part B: room-draw blind duration ================= */

test('room-draw blind-duration-fixed-20: blind finishes at type+1, owner resumes next tick', () => {
  const s = synthSession([synthMap({ id: 900, funcs: ['', '2904'] })]); // op41(4) mode 0
  s.loadMap(900);
  assert.equal(s.snapshot().mapEffect.type, 4);
  assert.equal(s.snapshot().mapEffect.total, 4, 'counter = type, never fixed 20');
  for (let i = 0; i < 5; i++) s.tick();
  assert.equal(s.snapshot().mapEffect, null, 'type + 1 terminates effect painting');
  assert.equal(s.snapshot().wait, 'mapEffect', 'owner still waits on the terminating tick');
  assert.equal(ticksWhile(s, 'mapEffect'), 1, 'the next owner tick resumes the script');
});

/* ================= Part B: choice-select ================= */

test('choice-select empty-label-line-count: a zero-length label is 0 lines', () => {
  assert.equal(hfChoiceLineCount('', 162), 0);
  assert.deepEqual(wrapChoiceLabel('', 162), []);
  const owner = createNativeChoice({ id: 'e', opcode: 51, labels: ['', 'B'], W: 240, H: 400 });
  const row = owner.snapshot().rows[0];
  assert.equal(row.lineCount, 0);
  assert.equal(row.h, 5, 'rowH = 15*0+5');
});

test('choice-select escape-bytes-not-zero-width: &/|/{/}/$/\\ are zero-width', () => {
  assert.equal(hfChoiceLineCount('a&b', 162), 1);
  assert.equal(hfChoiceLineCount('a&b', 14), 1, 'escape never triggers a wrap');
  assert.deepEqual(wrapChoiceLabel('a&b', 162), ['ab'], 'escape byte not drawn');
  assert.deepEqual(wrapChoiceLabel('a;b', 162), ['a', 'b'], "';' still newlines");
  for (const esc of ['&', '|', '{', '}', '$', '\\']) {
    assert.deepEqual(wrapChoiceLabel(`a${esc}b`, 162), ['ab'], `${esc} is zero-width`);
  }
});

test('choice-select extra-numeric-key-aliases: raw ints 5/7/9 are not native codes', () => {
  const c = createNativeChoice({ id: 'k', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  assert.equal(c.handleKey(5).effect, 'none', 'raw 5 no longer OK');
  assert.equal(c.handleKey(7).effect, 'none', 'raw 7 no longer notebook');
  assert.equal(c.handleKey(9).effect, 'none', 'raw 9 no longer keyword');
  assert.equal(c.handleKey(53).effect, 'confirm', "ASCII '5' still OK");
});

test('choice-select dom-row-layer-extra-input: transparent layer is inspect-only', () => {
  const start = appSrc.indexOf('function syncNativeChoiceLayer');
  assert.ok(start > 0);
  const body = appSrc.slice(start, appSrc.indexOf('\n}', start));
  assert.ok(body.includes('if (!INSPECT)'), 'the focus/Tab/Enter path is gated to ?inspect=1');
});

/* ================= Part B: keypad 2/8 doc wording ================= */

test('keypad-2-8-inverted: docs no longer assert the native-faithful port mapping', () => {
  assert.ok(inputSrc.includes('host convention'), 'input.js header documents the host flip');
  assert.ok(inputSrc.includes('01479f0'), 'input.js header cites the decision commit');
});

test('keypad-2-8-inverted: the local analysis record is marked stale', { skip: keypadRec === null && '.analysis record absent (gitignored)' }, () => {
  assert.ok(keypadRec.includes('STALE'), 'the record is marked stale');
  assert.ok(keypadRec.includes("'2' = DOWN") || keypadRec.includes('2 = DOWN'),
    'the record states the host convention');
  void ROOT;
});
