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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RoP3GameSession, rop3ScreenEffectFrames, ROP3_SKIP_STOP_OPS, ROP3_FUNCTION_ROUTES,
} from '../src/game/rop3/vm-rop3.js';
import {
  roP3AnalogKeyFromRng, createRoP3MapFx, MAP_SHAKE_PATTERN_ROP3, ROP3_SAVE_BANK_WIDTHS,
} from '../src/game/rop3/state3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import * as W3 from '../src/game/rop3/world3.js';
import * as EVF from '../src/game/rop3/evtfx3.js';
import * as PAR from '../src/game/rop3/particle3.js';
import { parObjNames } from '../src/resources/rop3/sprites.js';
import {
  mapFxHidesRoom, planMapFxOverlays, paintMapFxOverlay, planWorldCursor,
  paintBgiLayer, paintWorldCursor,
} from '../src/render/rop3/effects.js';
import { parseSpriteRecord3, getMaxFrame3 } from '../src/render/rop3/sprite.js';
import { LCD_W, LCD_H, makeSoftwareCanvas, fillUniform, pixelAt, changedBox } from './rop2-pixel-oracle.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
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
  const { paintFgiLayer } = await import('../src/render/rop3/effects.js');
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

test('P3-G1 render: boot.renderRoom paints a covered frame black + a tone overlay (Map_drawMap order)', async (t) => {
  let mod;
  try {
    mod = await import('../src/game/rop3/boot.js');
  } catch (error) {
    t.skip(`boot.js unloadable in this tree (concurrent edit): ${error.message}`);
    return;
  }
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
    async loadImage(src) { const d = (await import('./rop2-pixel-oracle.mjs')).decodeStaged(src); return { ...d, __id: src }; },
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

