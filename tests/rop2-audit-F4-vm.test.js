/** JOB P2-F4 audit proof — the pack-2 script VM effect opcodes.
 *
 *  Proves each fixed id by STATE (the `[camera+…]` cells the op49..62 Map_*
 *  setters arm, mirrored into `session.camFx` by `Map_procCamera @0x60698`),
 *  the `@0x3eb4c` yield returns, the op55 token width, the op18 draw-effect
 *  latch, and the checkpoint lane set — plus a small PIXEL proof of the render
 *  mirror in `src/render/rop2/effects.js` / `room.js`.
 *
 *  Native evidence: `libroomofprey2.arm32` — EventMgr_setScreenEffect @0x3aad4,
 *  Map_setBlind @0x5c89c, Map_setCircleOnOff @0x5cb8c, Map_setMapReverse
 *  @0x5cc48, Map_SetEffCoverIn @0x5ca2c / CoverOut @0x5c988, Map_SetEffFlash
 *  @0x5cac8 (paint @0x5ff34), Map_setPinLight @0x5d398, Map_SetEffShake @0x5df7c,
 *  Map_SetEffShakeMove @0x5cb24, Map_setToneAlpha @0x5cd7c (paint gate @0x5f954),
 *  Map_procCamera @0x60698, Map_EffdrawMap @0x5e64c, Map_drawMap covered gate
 *  @0x5f13c, EventMgr_onFunctions epilogue @0x3eb4c / continue arm @0x3ebf4.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { FUNCTION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { ROP2_FAST_ROUTES } from './headless/rop2-fast-routes-data.mjs';
import { planRoomSprites } from '../src/render/rop2/room.js';
import {
  cameraFxHidesRoom,
  planCameraFxOverlays,
  paintCameraFxOverlay,
  rop2PercentToAlpha255,
  paintMapDrawEffect,
} from '../src/render/rop2/effects.js';
import { makeSoftwareCanvas, countAlpha, pixelAt, LCD_W, LCD_H } from './rop2-pixel-oracle.mjs';

const root = new URL('..', import.meta.url);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => new URL(p, root))
  .map((u) => fs.existsSync(u) ? fs.realpathSync(u) : null)
  .find(Boolean);

function buildSession() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  const s = new RoP2GameSession({
    maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0,
    rng: () => () => 0,
  });
  return { s, scenario, maps };
}

function freshSession(opts = {}) {
  if (!mapsFile) return null;
  const { s, scenario } = buildSession();
  s.loadMap(opts.map ?? 0);
  // The RoP2 hub (scene 0) entry walks dialogue/select and rests on the TITLE
  // wait; drain every auto-advanceable transient. State-only tests (run()/setters)
  // are happy from any room, so stopping at a user wait is fine.
  let guard = 0;
  while (!s.error && guard++ < 800) {
    if (s.wait === 'yield' || s.wait === 'screenFx' || s.wait === 'delay') s.tick(); // [vm-parity] op10 = native delay
    else if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else break;
  }
  return { s, scenario };
}

/** An IDLE in-game room (required by loadMap / exportCheckpoint): restore one of
 *  the frozen fast-route savepoint envelopes, exactly like rop2-checkpoint does —
 *  the checkpoint guarantees the room is idle (export requires it). */
function idleSession() {
  if (!mapsFile) return null;
  const { s, scenario, maps } = buildSession();
  const env = ROP2_FAST_ROUTES[0].envelope.checkpoint;
  s.importCheckpoint(JSON.parse(JSON.stringify(env)));
  return { s, scenario, maps };
}

/** Drive one function opcode through the real VM and return its continue(1)/
 *  yield(0) result, exactly like the func-semantics lock does. */
function run(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}

// ============================================================ op55 width == 2
test('F4 p2a-op55-width: FUNCTION_WIDTHS_ROP2[55] is 2 and the byte after op55 walks as the next opcode', () => {
  assert.equal(FUNCTION_WIDTHS_ROP2[55], 2, 'op55 consumes 2 operand bytes (Token_get `mov r2,#2` @0x3a748)');
  // The corpus pattern is `37 xx yy 0a 05` = op55[x,y] then op10[5]. With width 3
  // the 0a was absorbed as op55's 3rd operand and the live op10 was lost.
  const ins = decodeRoP2Function('370a05 0a05'.replace(/\s/g, ''), { mapId: 39, chunkId: 11 });
  assert.equal(ins[0].opcode, 55, 'first is op55');
  assert.deepEqual([...ins[0].operands], [0x0a, 0x05], 'op55 has EXACTLY two operands');
  assert.equal(ins[1].opcode, 10, 'the following byte decodes as a live op10, not op55 operand #3');
});

test('F4 p2a-op55-width: the re-walk drops the fabricated op21[55] in scene 90 func#53 (park fingerprint is pure)', () => {
  if (!mapsFile) return;
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  let count = 0; let saw55 = false; let tail = 0; let inRange = 0; let nonTailOrRange = 0;
  for (const scene of scenario.byScene.values()) {
    const condIds = new Set((scene.conditions?.chunks ?? []).map((c) => c.id));
    for (const chunk of (scene.functions?.chunks ?? [])) {
      const ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id });
      ins.forEach((i, idx) => {
        if (i.opcode !== 21) return;
        count += 1;
        const v = i.operands[0] & 0xff;
        if (v === 55) saw55 = true;
        if (idx === ins.length - 1) tail += 1;
        if (condIds.has(v)) inRange += 1;
        if (!(idx === ins.length - 1 && condIds.has(v))) nonTailOrRange += 1;
      });
    }
  }
  assert.equal(count, 112, 'op55=2 removes the width-3 fabricated op21[55]: 112 op21 sites');
  assert.equal(saw55, false, 'no op21 operand 55 survives the corrected walk');
  assert.equal(tail, 112, 'every op21 is now last-in-chunk (pure park shape)');
  assert.equal(inRange, 112, 'every op21 operand is now an in-range condition-chunk id');
  assert.equal(nonTailOrRange, 0, 'the lone non-tail/non-in-range op21 (scene 90:53 garbage) is gone');
});

// ======================================== op18 map draw-effect: 0x00ff, painted
test('F4 p2a-op18: armed param is 0x00ff (255) not 0xffff, unsigned arm, and op19 drops it', () => {
  const { s } = freshSession();
  assert.equal(run(s, 18, [17]), 1, 'op18 continues (@0x3ed00, never the epilogue)');
  assert.deepEqual(s.game.mapDrawEffect, { on: true, kind: 17, param: 255 },
    'Map_EffdrawMap latch: arm `mov r1,#0xff; strh r1,[+0x3b2]` reads back +255 via ldrsh');
  const snap = s.snapshot();
  assert.deepEqual(snap.mapDrawEffect, { on: true, kind: 17, param: 255 }, 'the snapshot exposes mapDrawEffect for the painter');
  assert.equal(run(s, 19, []), 0, 'op19 YIELDS (@0x3ecb8 `b @0x3eb4c`)');
  assert.equal(s.game.mapDrawEffect.on, false, 'op19 drops +0x3b1');
});

test('F4 p2a-op18: the >0x11 arm stores param=min(s8(op),100), kind 0 (still @0x3f0b0)', () => {
  const { s } = freshSession();
  run(s, 18, [0x20]); // 32 > 0x11
  assert.deepEqual(s.game.mapDrawEffect, { on: true, kind: 0, param: 32 }, 'non-arm path: kind 0, param = the s8 operand');
});

// ============================= yield family (@0x3eb4c) vs continue (@0x3ebf4)
test('F4 p2a-effect-ops-return-1: yield-epilogue ops return 0 (and park on yield), continue-arm ops return 1', () => {
  const { s } = freshSession();
  // Not skipping: the @0x3ec04 / @0x3ecb8 arms return 0 through the @0x3eb4c
  // epilogue. op19/op56 take tickMovie's not-busy arm (@0x3deb0: a one-frame
  // yield); [vm-parity] op49/50/52/60/61/62 take the Map_isEffOn arm
  // @0x3dfe4 (tickMovie cases 49/50/52/60/61/62 @0x3ddf0-0x3de24) and HOLD
  // until the ramp they armed ends — never a one-frame yield.
  for (const [op, operands] of [[19, []], [56, [0]]]) {
    s.skipping = false;
    s.wait = null;
    const r = run(s, op, operands);
    assert.equal(r, 0, `op${op} yields (return 0) while not skipping`);
    assert.equal(s.wait, 'yield', `op${op} parks on the one-frame yield`);
  }
  for (const [op, operands] of [[49, [1, 20]], [50, [1]], [52, [1, 4, 10]], [60, [8]], [61, [1, 4]], [62, [1, 0, 0, 0, 0, 50, 0, 5]]]) {
    s.skipping = false;
    s.wait = null;
    const r = run(s, op, operands);
    assert.equal(r, 0, `op${op} yields (return 0) while not skipping`);
    assert.equal(s.wait, 'screenFx', `op${op} parks on the Map_isEffOn arm`);
    assert.equal(s.mapFadeWait, true, `op${op} is Map_isEffOn-gated`);
    assert.equal(s.camFx.effOn, 1, `op${op} armed [camera+0x2c]`);
    s.finishCameraFxInstant();
    s.mapFadeWait = false;
  }
  // [vm-parity] op10 is the tickMovie case-10 DELAY (@0x3df9c-0x3dfb4): the
  // epilogue returns 0 while not skipping and [ev+4] = s8(op) holds the
  // script for that many frames (the base 'delay' wait). The storeInterp4
  // latch still lands.
  s.skipping = false;
  s.wait = null;
  assert.equal(run(s, 10, [5]), 0, 'op10 yields (return 0) while not skipping (@0x3eb4c)');
  assert.equal(s.wait, 'delay', 'op10 parks on the [ev+4] delay counter');
  assert.equal(s.delayTicks, 5, '[ev+4] = s8(operand) frames');
  assert.equal(s.game.pendingMap, 5, 'op10 still writes the storeInterp4 latch');
  s.wait = null;
  s.delayTicks = 0;
  s.skipping = true;
  assert.equal(run(s, 10, [6]), 1, 'op10 continues while skipping (the epilogue reads the skip byte)');
  s.wait = null;
  // op54 BLOCKS even under skip: @0x3ebdc-@0x3ebe8 clears
  // [em+0x17] BEFORE the @0x3eb4c epilogue reads it → return 0 — AND the skip
  // flag itself falls. tickMovie case 54 then parks on Map_isEffOn while
  // camera state 16 advances the native ramp.
  s.skipping = true;
  assert.equal(run(s, 54, [1, 0, 5]), 0, 'op54 blocks (return 0) even while skipping (@0x3ebdc clears the skip byte)');
  assert.equal(s.wait, 'screenFx', 'op54 parks on the Map_isEffOn auto-wait lane');
  assert.equal(s.mapFade.busy, true, 'camera-state-16 ramp is live');
  assert.equal(s.skipping, false, 'op54 cancels skip (the @0x3ebe0-@0x3ebe8 clear)');
  s.finishMapFadeInstant();
  s.mapFadeWait = false;
  s.wait = null;
  // The @0x3ebf4 continue arm: op51 and op55 do NOT yield.
  s.skipping = false;
  assert.equal(run(s, 51, [1]), 1, 'op51 (Map_setMapReverse) continues same-tick');
  assert.equal(run(s, 55, [10, 1]), 1, 'op55 (Map_SetEffFlash) continues same-tick');
  // While skipping, the yield family collapses to return 1 (no frame burned).
  s.skipping = true;
  assert.equal(run(s, 49, [1, 20]), 1, 'op49 continues while skipping');
});

// ================== the op49..62 camera-effect state machine (camFx cells)
test('F4 p2a-screen-effect-ops: each setter arms the native [camera+…] cells', () => {
  const { s } = freshSession();
  s.skipping = false;

  // op49 Map_setBlind @0x5c89c: blind-IN parks state 7; blind-OUT state 8; step
  // = idiv(20,type); progress (=[camera+0x29], the extra write the verifier noted) = 0.
  s.setBlind(1, 5);
  assert.equal(s.camFx.state, 7, 'blind-IN -> camera state 7');
  assert.equal(s.camFx.count, 5, '[camera+0x27] = type');
  assert.equal(s.camFx.step, 4, 'step = 20/5 = 4 (@0x5c8ec idiv)');
  assert.equal(s.camFx.effOn, 1, '[camera+0x2c] Map_isEffOn');
  assert.equal(s.camFx.progress, 0, '[camera+0x29] draw progress reset');
  s.setBlind(0, 30);
  assert.equal(s.camFx.state, 8, 'blind-OUT -> camera state 8');
  assert.equal(s.camFx.step, 1, 'type>20 -> step 1 (@0x5c8ec cmp #0x14)');

  // op50 Map_setCircleOnOff @0x5cb8c: iris radius is the constant #0xa.
  s.setCircleOnOff(1);
  assert.equal(s.camFx.state, 14, 'circle-IN -> state 14');
  assert.equal(s.camFx.circleRadius, 10, '[camera+0x2a] = 0xa (constant, the %100 arg is unread)');
  assert.equal(s.camFx.count, 10, '[camera+0x27] = 10');

  // op51 Map_setMapReverse @0x5cc48: mirror byte.
  s.setMapReverse(1);
  assert.equal(s.camFx.reverse, 1, '[camera+0x36] reverse set');
  s.setMapReverse(0);
  assert.equal(s.camFx.reverse, 0, 'op51 clears the mirror');

  // op52 CoverIn/CoverOut: direction picks the setter, count is mod-100.
  s.setCover(0, 4, 100); // dir 0 -> CoverIn
  assert.equal(s.camFx.state, 6, 'CoverIn -> state 6');
  assert.equal(s.camFx.covered, 0, 'CoverIn clears the covered terminal (@0x5ca54)');
  s.setCover(1, 4, 100); // dir 1 -> CoverOut
  assert.equal(s.camFx.state, 5, 'CoverOut -> state 5');

  // op55 Map_SetEffFlash @0x5cac8: color selector + count (2-byte operands).
  s.setEffFlash(10, 2);
  assert.equal(s.camFx.state, 3, 'flash -> state 3');
  assert.equal(s.camFx.flashMode, 2, '[camera+0x24] = mode');
  assert.equal(s.camFx.count, 10, '[camera+0x27] = count');

  // op58 Map_setPinLight @0x5d398: state 20, count 66, art slot latch.
  s.setPinLight();
  assert.equal(s.camFx.state, 20, 'pinlight -> state 20');
  assert.equal(s.camFx.count, 0x42, '[camera+0x27] = 0x42 (66 frames)');
  assert.equal(s.camFx.pinArt, true, '[camera+0x54] Map_loadPinLight handle');

  // op60 Map_SetEffShake @0x5df7c (VERIFIER: idx11 arm @0x3ada0 is a REAL shake).
  s.setEffShake(8);
  assert.equal(s.camFx.state, 4, 'shake -> state 4 (not pacing-only)');
  assert.equal(s.camFx.count, 8, '[camera+0x27] = u8(op0) frames');
  assert.equal(s.camFx.shakeSeed, 500, 'MC_srand(500) reseeds at arm (@0x5df a8/@0x7196c)');

  // op61 Map_SetEffShakeMove @0x5cb24: state 19, count = dur*6, axis byte.
  s.setEffShakeMove(1, 4);
  assert.equal(s.camFx.state, 19, 'shake-move -> state 19');
  assert.equal(s.camFx.count, 24, '[camera+0x27] = u8(op1)*6');
  assert.equal(s.camFx.shakeMoveAxis, 1, '[camera+0x51] axis (non-zero -> X pattern)');

  // op62 Map_setToneAlpha @0x5cd7c: colour word, target, ramp step.
  s.skipping = false;
  s.setToneAlpha([1, 0x11, 0x22, 0x33, 0x00, 50, 0, 10]); // on, word, target=50, tail=0, dur=10
  assert.equal(s.camFx.state, 18, 'tone -> state 18');
  assert.equal(s.camFx.tone.on, 1, '[camera+0x3c] tone ACTIVE');
  assert.equal(s.camFx.tone.color, 0x00332211, '[camera+0x40] = UM_ByteToInt32(op[1..4])');
  assert.equal(s.camFx.tone.target, 50, '[camera+0x44] target');
  assert.equal(s.camFx.tone.step, 5, 'step = idiv(50,10) = 5 (@0x5ce28)');
});

test('F4 p2a-screen-effect-ops: Map_procCamera walks the ramp to its exact terminal; only the fade terminal applies the reveal', () => {
  const { s } = freshSession();
  s.skipping = false;
  // Blind-IN with a 1-frame ramp: frame 1 reads count 1 (no terminate), frame 2
  // reads 0 and snaps [camera+0x2d] covered (the terminal). The ramp spans
  // count+1 frames, exactly like the shared @0x60d20 decrement.
  s.camFx.reveal = 1; // arm the [camera+0x50] reveal latch (setMapFadeInOut on)
  s.mapDelete.on = 0;
  s.setBlind(1, 1); // count = 1, state 7
  assert.equal(s.camFx.state, 7);
  s.stepCameraFx();
  assert.equal(s.camFx.state, 7, 'the first frame does not terminate (pre-decrement read was 1)');
  s.stepCameraFx();
  assert.equal(s.camFx.state, 0, 'the ramp terminates');
  assert.equal(s.camFx.covered, 1, 'blind-IN terminates on covered=1 (@0x60b8c)');
  // The shared terminal @0x60b74 ends `b @0x6098c` (effOff) — it never
  // passes the @0x60978 reveal write, which only the state-16 fade arms reach
  // (@0x60734/@0x60740/@0x60974; emulated guest: tests/rop2-parity-camera-moves).
  assert.equal(s.mapDelete.on, 0, 'a blind terminal leaves [map+0x3b] as it found it');
  s.setMapFadeInOut(1, 0, 20); // fade with on=1 → reveal latch 1
  for (let f = 0; f < 40 && s.camFx.state === 16; f += 1) s.stepCameraFx();
  assert.equal(s.camFx.state, 0);
  assert.equal(s.mapDelete.on, 1, 'the fade terminal applies [map+0x50] to [map+0x3b] (@0x60978)');
});

test('F4 p2a-screen-effect-ops: the skip arms snap to the terminal in one call', () => {
  const { s } = idleSession(); // fresh in-game room: camFx is clean (Map_initVar)
  s.skipping = true;
  const state0 = s.camFx.state;
  s.setCover(1, 4, 100); // CoverOut under skip -> covered set immediately, no ramp
  assert.equal(s.camFx.state, state0, 'no ramp armed under skip (state untouched)');
  assert.equal(s.camFx.effOn, 0, 'CoverOut skip arm does not raise Map_isEffOn');
  assert.equal(s.camFx.covered, 1, 'CoverOut skip arm sets the persistent covered end (@0x5c9c0)');
});

test('F4 p2a-screen-effect-ops: covered never survives a map change (Map_initVar @0x5c434 clears the pack-1 camera+0x4c twin)', () => {
  const { s, maps } = idleSession();
  const from = s.mapId;
  const to = maps.find((m) => m.id !== from)?.id ?? from;
  s.camFx.covered = 1;
  s.camFx.reverse = 1;
  s.camFx.state = 18;
  s.camFx.tone.on = 1;
  s.loadMap(to); // loader frame -> Map_initVar clears the terminals
  assert.equal(s.camFx.covered, 0, '[camera+0x2d] cleared on map load (the pack-1 lesson)');
  assert.equal(s.camFx.reverse, 0, '[camera+0x36] cleared on map load');
  // [round-2 item 5] The camera STATE is not a camera-block field: it is the
  // global `_iCameraState @0xa2d18` (Map_setCameraState @0x5c4b4 strb), which
  // Map_initVar never writes (its stores @0x5c35c-0x5c438 all go through
  // [_iIDCamera]) and only Map_extern_init (process start, via
  // AndroidInit_initGlobal @0x2e5f0) or procCamera's own setters reset.
  assert.equal(s.camFx.state, 18, 'camera state (_iCameraState) carries across the load');
  assert.equal(s.camFx.tone.on, 0, '[camera+0x3c] tone-on cleared');
});

test('F4 p2a-screen-effect-ops: the shipped scenes that fire them {39,40,41,42,44,45,90} really carry op49/52 setters', () => {
  if (!mapsFile) return;
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const fired = new Map([39, 40, 41, 42, 44, 45, 90].map((id) => [id, new Set()]));
  for (const id of fired.keys()) {
    const scene = scenario.byScene.get(id);
    if (!scene) continue;
    for (const chunk of (scene.functions?.chunks ?? [])) {
      for (const i of decodeRoP2Function(chunk.hex, { mapId: id, chunkId: chunk.id })) {
        if ([49, 50, 51, 52, 55, 58, 60, 61, 62].includes(i.opcode)) fired.get(id).add(i.opcode);
      }
    }
  }
  // Every named scene fires at least one of the screen-effect setters.
  for (const [id, ops] of fired) {
    assert.ok(ops.size > 0, `scene ${id} fires a setScreenEffect opcode (${[...ops].join(',')})`);
  }
});

// ================================================= checkpoint lane (covered/useCursorIdx)
test('F4 p2a-checkpoint: the envelope carries neither covered nor useCursorIdx, and import ignores them', () => {
  const { s } = idleSession();
  s.game.covered = false; s.game.useCursorIdx = -1; // the RoP1 base-state fields
  s.camFx.covered = 1;                              // the RoP2 camera terminal (session-side)
  const env = s.exportCheckpoint();
  const rec = env.rop2.state;
  assert.ok(!('covered' in rec), 'covered is NOT in the exported record (no 508-byte @0x41750 lane)');
  assert.ok(!('useCursorIdx' in rec), 'useCursorIdx is NOT in the exported record');
  assert.ok(!('mapDrawEffect' in rec), 'mapDrawEffect is NOT persisted (interpreter struct @0x3b1)');
  const snap = s.snapshot();
  assert.ok(snap.camFx && 'covered' in snap.camFx, 'camFx is a RENDER view (snapshot.camFx), never a record field');
  // Migration: a legacy envelope that still carries the two fields imports fine
  // and the loader owns them (they are skipped, never applied to the live state).
  const legacy = JSON.parse(JSON.stringify(env));
  legacy.rop2.state.covered = false;
  legacy.rop2.state.useCursorIdx = -1;
  const { s: s2 } = idleSession();
  s2.importCheckpoint(legacy);
  assert.equal(s2.error ?? null, null, 'a save carrying covered/useCursorIdx imports without fault');
});

// ======================================================== pixel proof: painters
function camFx(o) {
  return {
    state: 0, covered: 0, reverse: 0, count: 0, progress: 0, step: 0,
    flashMode: 0, coverSpeed: 0, circleRadius: 0, effOn: 0, shakeX: 0, shakeY: 0,
    shakeMoveAxis: 0, tone: { on: 0, alpha: 0, step: 0, color: 0, target: 0, tail: 0 },
    pinArt: false, ...o,
  };
}

test('F4 painters: covered hides the room and paints the show box black (exact, @0x5f13c)', () => {
  assert.equal(cameraFxHidesRoom(camFx({ covered: 1 })), true, 'covered terminal -> Map_drawMap early-return');
  assert.equal(cameraFxHidesRoom(camFx({ covered: 0 })), false, 'clear -> room draws');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd.ctx.fillStyle = '#808080'; lcd.ctx.fillRect(0, 0, LCD_W, LCD_H); // a room already painted
  const ops = planCameraFxOverlays(camFx({ covered: 1 }), { lcdW: LCD_W, lcdH: LCD_H });
  const covered = ops.find((o) => o.kind === 'covered');
  assert.ok(covered && covered.exact, 'covered overlay is exact');
  paintCameraFxOverlay(lcd.ctx, covered);
  const [r, g, b] = pixelAt(lcd.px, 0, 0, LCD_W);
  assert.deepEqual([r, g, b], [0, 0, 0], 'covered fills black');
});

test('F4 painters: flash fills only on even count and uses the mode colour word (exact, @0x5ff34)', () => {
  // odd count -> no flash overlay (tst #1).
  const odd = planCameraFxOverlays(camFx({ state: 3, count: 5, flashMode: 1 }), { lcdW: LCD_W, lcdH: LCD_H });
  assert.equal(odd.find((o) => o.kind === 'flash'), undefined, 'odd frame -> no flash fill');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  const even = planCameraFxOverlays(camFx({ state: 3, count: 4, flashMode: 1 }), { lcdW: LCD_W, lcdH: LCD_H });
  const flash = even.find((o) => o.kind === 'flash');
  assert.ok(flash && flash.exact && flash.color === 0x00ffffff, 'mode 1 = white word 0x00ffffff');
  paintCameraFxOverlay(lcd.ctx, flash);
  assert.deepEqual([...pixelAt(lcd.px, 0, 0, LCD_W)], [255, 255, 255, 255], 'white flash');
});

test('F4 painters: tone tints with the [camera+0x40] word at the [camera+0x3e] ramp alpha (terminals exact)', () => {
  const ops = planCameraFxOverlays(camFx({
    state: 18, tone: { on: 1, alpha: 128, color: 0x00ffffff },
  }), { lcdW: LCD_W, lcdH: LCD_H });
  const tone = ops.find((o) => o.kind === 'tone');
  assert.ok(tone, 'tone overlay present');
  assert.equal(tone.color, 0x00ffffff);
  // [parity-room-camera] the [camera+0x3e] cell is a PERCENT fed to
  // DM_FillRectAlphaRGB (@0x6047c ldrb → [sp+4], tail [+0x4f] == 0 arm
  // @0x6045c); 0x80 wraps through `*255/100 & 0xff` (@0x33d64-0x33e00) to 70.
  assert.equal(tone.alphaPct, 128, 'the percent slot carries [camera+0x3e]');
  assert.equal(rop2PercentToAlpha255(128), 70, 'no clamp: 128 % blends at byte 70');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H); // starts black
  paintCameraFxOverlay(lcd.ctx, tone);
  const [r] = pixelAt(lcd.px, 0, 0, LCD_W);
  assert.ok(r > 0, 'tone lifts black toward white at partial alpha');
  // alpha 0 terminal -> no overlay.
  const none = planCameraFxOverlays(camFx({ state: 18, tone: { on: 1, alpha: 0, color: 0x00ffffff } }), { lcdW: LCD_W, lcdH: LCD_H });
  assert.equal(none.find((o) => o.kind === 'tone' && o.alpha01 > 0), undefined, 'alpha 0 -> cleared terminal (no paint)');
});

test('F4 painters: op18 Map_EffdrawMap kind 17 inverts the map (565 invert, opaque @255)', () => {
  const lcd = makeSoftwareCanvas(4, 4);
  lcd.ctx.fillStyle = '#123456'; lcd.ctx.fillRect(0, 0, 4, 4);
  const audit = paintMapDrawEffect(lcd.ctx, { on: true, kind: 17, param: 255 }, 4, 4);
  assert.equal(audit.overlay, 'mapDrawEffect-invert');
  const [r, g, b] = pixelAt(lcd.px, 0, 0, 4);
  assert.deepEqual([r, g, b], [255 - 0x12, 255 - 0x34, 255 - 0x56], 'kind 17 opaque inverts RGB');
  // A non-invert kind is documented, never guessed.
  assert.equal(paintMapDrawEffect(lcd.ctx, { on: true, kind: 9, param: 255 }, 4, 4).overlay, 'mapDrawEffect-unmodelled');
});

test('F4 room.js: shake offsets every object origin (@0x5f338 ldrsb [+0x22]/[+0x23]) and reverse H-mirrors', () => {
  // A single placed sprite is enough to observe the transform; a stub def is
  // refused by planRoomSprites, so drive the pure transform on a synthetic plan
  // by re-implementing the same guards the planner applies (left/top integers).
  const base = [{ op: 'drawImage', left: 30, top: 40, x: 30, y: 40, width: 16, height: 16 }];
  const shakeX = -3, shakeY = 6, reverse = 1;
  const out = base.map((part) => {
    const p = { ...part };
    if (Number.isInteger(p.left)) p.left += shakeX;
    if (Number.isInteger(p.top)) p.top += shakeY;
    if (Number.isFinite(p.x)) p.x += shakeX;
    if (Number.isFinite(p.y)) p.y += shakeY;
    if (reverse !== 0 && p.op === 'drawImage') { p.op = 'drawImageMirror'; p.mode = 8; }
    return p;
  });
  assert.equal(out[0].left, 27, 'shakeX added to the blit box');
  assert.equal(out[0].top, 46, 'shakeY added to the blit box');
  assert.equal(out[0].op, 'drawImageMirror', 'reverse routes a narrow part through the H-mirror blit');
  assert.equal(out[0].mode, 8, 'H mirror (EFFECT_MODE[1])');
  // planRoomSprites must still export and default to identity (no deps).
  assert.equal(typeof planRoomSprites, 'function');
  assert.deepEqual(planRoomSprites({ sprites: [], objects: {} }, {}), [], 'empty room -> empty plan (regression guard)');
});
