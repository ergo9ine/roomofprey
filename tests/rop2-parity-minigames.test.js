/** Pack 2 (검은방 2) minigame NATIVE-PARITY regressions.
 *
 *  Every assertion below is pinned to instructions of
 *  .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (addresses cited
 *  inline) and guards one mismatch the 2026-09-30 parity pass fixed:
 *   - P2-TIMING-VARIANT        Initialize 0x67bd0/0x67bd4 (slot 4 short, 8 long)
 *   - P2-MINI-SECOND-ZERO      drawTimer secs==0 (remaining < 1000 ms) ends slots 4/6/8/9
 *   - P2-BALANCE-CLAMP         each sweep direction tests ONE edge (0x67018 / 0x670d4)
 *   - P2-BALANCE-FINAL-STEP    the secs==0 frame verdicts WITHOUT a sweep step
 *   - Balance art              3-segment rows, ticks oy+0x44, cursor oy+0x3a, 17-frame gauge
 *   - P2-TIMING-ANIMATION      per-glyph frame bytes (0x66258/0x662f0/0x66348)
 *   - P2-TIMING-BASE-LAYER     base glyph + progress/settled overlay (0x66264 → 0x665e4/0x6656c)
 *   - Timing pressKey          unbounded pos byte (0x64348..0x643d8)
 *   - Timing HP bar / keypad frame / panel blend 3
 *   - P2-PUZZLE-RECOVERY       command 2→1→0, held cleared twice (0x668f8..0x66904)
 *   - P2-PUZZLE-CURSOR-*       8 blended rects drawn LAST (0x65598, 0x6692c); 34×34 mode-3 held fill
 *   - P2-ANA-SPIN-RENDER       cells 0,1,2 then settle; cursor row strip hidden; marks during spin
 *   - Ana digit clip 10×12     DM_DrawImageClip r3=w, [sp]=h (0x67830 / 0x67808)
 *   - P2-DIGI-PRESS-PHASE      flash drawn once then consumed; OK verdict in the renderer frame
 *   - P2-DIGI-SCREEN-BLEND     blend byte 4 honoured by the painter's 565 leaf
 *   - DrawPopUp result card    title y+0x11 / divider y+0x1e (0x657d0/0x657d4)
 *   - NOKEY                    KeyProc 0x67fb8 returns on −9999
 *   - P2-MINI-KEY-LATCH        MiniGame_KeyPressed 0x640d4 — one key per frame (real app.js host)
 *   - P2-TC-01                 the SetPop(1)→SetPop(2) settle frame banks TWO result-cue requests
 *   - P2-TC-02                 a hidden-gap clock sample fails the Timing countdown (live-clock draw)
 *   - P2-MINI-HUD-FADE         drawUI @0x686f0 settles room-OK debt (95 -> 135/175/215/255 ramp)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import * as rules from '../src/game/rop2/minigames/index.js';
import { createMiniGame, stepMiniGame, renderMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { displaySeconds, TIMER_DURATION_MS, NOKEY, ART_CHILD_SIZES } from '../src/game/rop2/minigames/contract.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';
import { timedHost } from './helpers/rop2-s13-r4-host.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { TIMING_OFF, glyphX } from '../src/game/rop2/minigames/timing.js';
import { gaugeFrame } from '../src/game/rop2/minigames/balance.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame, validateRoP2MinigameArt } from '../src/render/rop2/minigame.js';
import { effectBlendTableValue } from '../src/render/rop2/effects.js';
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';

const ROOT = resolve(import.meta.dirname, '..');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const requiresNative = { skip: !existsSync(NATIVE) && 'original ELF not available' };

const tick = (st, nowMs = st.nowMs, frames = 1) => stepMiniGame(st, { type: 'tick', nowMs, frames }).state;
const key = (st, k) => stepMiniGame(st, k).state;
const play = (slot, ctx) => key(createMiniGame(slot, { nowMs: 0, ...ctx }), KEY.OK);

/* ------------------------------------------------------------ ELF reader -- */
function elf() {
  const buf = readFileSync(NATIVE);
  const phoff = buf.readUInt32LE(0x1c); const phnum = buf.readUInt16LE(0x2c); const phent = buf.readUInt16LE(0x2a);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phent;
    if (buf.readUInt32LE(o) === 1) segs.push({ off: buf.readUInt32LE(o + 4), va: buf.readUInt32LE(o + 8), sz: buf.readUInt32LE(o + 16) });
  }
  const word = (va) => { const s = segs.find((g) => va >= g.va && va < g.va + g.sz); return buf.readUInt32LE(s.off + va - s.va); };
  // ARM data-processing immediate (rotated 8-bit)
  const imm = (w) => { const r = ((w >>> 8) & 0xf) * 2; const v = w & 0xff; return ((v >>> r) | (v << (32 - r))) >>> 0; };
  return { word, imm };
}

test('P2-TIMING-VARIANT: slot 4 takes the SHORT arm, slot 8 the LONG one (Initialize 0x67bd0..0x67c74)', requiresNative, () => {
  const { word, imm } = elf();
  assert.equal(word(0x67bd0), 0xe3520301);            // cmp r2, #0x04000000 (slot byte << 24 == 4)
  assert.equal(word(0x67bd4) >>> 24, 0x0a);           // beq → the slot-4 arm
  assert.equal(0x67bd4 + 8 + ((word(0x67bd4) << 8) >> 6), 0x67c40);
  const shortArm = { seqLen: imm(word(0x67c44)), durationMs: imm(word(0x67c48)) + imm(word(0x67c50)), rounds: imm(word(0x67c68)), penalty: imm(word(0x67c70)) };
  const longArm = { seqLen: imm(word(0x67bdc)), durationMs: imm(word(0x67be0)) + imm(word(0x67be8)), rounds: imm(word(0x67c00)), penalty: imm(word(0x67c08)) };
  assert.deepEqual(shortArm, { seqLen: 3, durationMs: 25000, rounds: 5, penalty: 2 });
  assert.deepEqual(longArm, { seqLen: 5, durationMs: 40000, rounds: 8, penalty: 4 });
  for (const [slot, arm] of [[4, shortArm], [8, longArm]]) {
    const st = createMiniGame(slot, { rng: () => 0, nowMs: 0 });
    assert.equal(st.seqLen, arm.seqLen);
    assert.equal(st.timer.durationMs, arm.durationMs);
    assert.equal(TIMER_DURATION_MS[slot], arm.durationMs);
    assert.equal(st.rounds, arm.rounds - 1, 'createNum @0x65c6c already counted the first command');
    assert.equal(st.penalty, arm.penalty);
    assert.equal(st.hp, 10);
  }
});

/* --------------------------------------------------- the seconds clock ---- */
test('P2-MINI-SECOND-ZERO: the timed slots end when the DISPLAYED seconds reach 0 (remaining < 1000 ms)', () => {
  const t = { durationMs: 10000, startMs: 0, accumMs: 0, paused: false };
  assert.equal(displaySeconds(t, 9000), 1);   // remaining 1000
  assert.equal(displaySeconds(t, 9001), 0);   // remaining 999
  assert.equal(displaySeconds(t, 10000), 0);  // duration ≤ elapsed
  assert.equal(displaySeconds({ ...t, paused: true, accumMs: 4500 }, 99999), 5); // paused: accum only
  // (each state gets its own countdown: the ctx timer object is shared by
  // reducer clones, and a verdict pauses it)
  for (const slot of [4, 8, 6, 9]) {
    const d = TIMER_DURATION_MS[slot];
    const fresh = () => play(slot, { rng: (lo) => (slot === 6 || slot === 9 ? 10 : lo) });
    assert.equal(tick(fresh(), d - 1000).popup, 'play', `slot ${slot} still playing at 1000 ms`);
    const end = tick(tick(fresh(), d - 1000), d - 999);
    if (slot === 4 || slot === 8) assert.equal(end.popup, 'failure', `slot ${slot} fails at 999 ms (0x65fb8 → SetPop(2))`);
    else { assert.notEqual(end.popup, 'play', `slot ${slot} verdicts at 999 ms (0x66cb8)`); assert.equal(end.verdicted, true); }
  }
});

/* ---------------------------------------------------------------- Balance - */
test('P2-BALANCE-CLAMP: after the right bounce the cursor rides 51,52,53 then returns (no pin at 50)', () => {
  let st = play(6, { rng: () => 10 });
  while (st.pos < 50) st = tick(st, 1);
  assert.deepEqual([st.pos, st.mode], [50, -1]); // 0x67024..0x6703c
  const trail = [];
  for (let i = 0; i < 8; i += 1) { st = tick(st, 1); trail.push([st.pos, st.mode]); }
  assert.deepEqual(trail, [[51, -2], [52, -3], [53, -4], [51, -5], [49, -6], [47, -7], [45, -8], [41, -9]]);
  // the left bounce mirrors it: −60 / +1, then the +1 rungs climb
  let l = play(9, { rng: () => -10 });
  while (l.pos > -60) l = tick(l, 1);
  assert.deepEqual([l.pos, l.mode], [-60, 1]);
  l = tick(l, 1);
  assert.deepEqual([l.pos, l.mode], [-59, 2]);
});

test('S14-01: MiniGame_Balance_drawTimer @0x6709c adds pos for mode -2..-4, moving right for first 3 frames of leftward sweep (ORIGINAL-BUG P2-S14-01)', () => {
  // MiniGame_Balance_drawTimer @0x66944: 0x67078 decrements mode.
  // 0x67094..0x670ac uses ADD position, MINI_BALANCE_DEFAULT_VALUE[0] (0x86444: 1)
  // for mode -2, -3, -4; subsequent rungs use subtraction at 0x67120/0x6718c/0x671dc.
  let st = play(6, { rng: () => 10 });
  while (st.pos < 50) st = tick(st, 1);
  assert.deepEqual([st.pos, st.mode], [50, -1]); // 0x67024..0x6703c
  const trail = [];
  for (let i = 0; i < 8; i += 1) { st = tick(st, 1); trail.push([st.pos, st.mode]); }
  assert.deepEqual(trail, [[51, -2], [52, -3], [53, -4], [51, -5], [49, -6], [47, -7], [45, -8], [41, -9]]);
});

test('P2-BALANCE-FINAL-STEP: the secs==0 frame verdicts the CURRENT position, with no sweep step', () => {
  // slot 6 zone [−28, 26]; pos 26 moving right at mode 14 (next step: mode 15 ≥ F[3] → +P[3] = 6)
  const at = () => ({ ...play(6, { rng: () => 10 }), pos: 26, mode: 14 });
  const edge = tick(at(), 9001); // remaining 999 → secs 0
  assert.equal(edge.popup, 'success', 'in zone at the verdict frame (0x66e58..0x66f20)');
  assert.equal(edge.pos, 26);
  assert.equal(edge.mode, 14);
  assert.equal(edge.result, 1);
  // one frame earlier (secs 1) the sweep still runs
  const before = tick(at(), 9000);
  assert.equal(before.popup, 'play');
  assert.equal(before.pos, 32);
  assert.equal(before.mode, 15);
});

test('S14-05: Balance ends when less than 1 second remains (ORIGINAL-BUG P2-S14-05 @0x66cb4)', () => {
  // MiniGame_Balance_drawTimer @0x66cb4 tests integer seconds == 0 instead of remaining ms <= 0.
  // At duration-1000ms (9000ms elapsed of 10000ms), remaining is 1000ms -> secs = 1 -> popup stays 'play'.
  // At duration-999ms (9001ms elapsed), remaining is 999ms -> secs = 0 -> evaluates and ends immediately.
  const at = () => ({ ...play(6, { rng: () => 10 }), pos: 0, mode: 1 });
  const stillPlay = tick(at(), 9000);
  assert.equal(stillPlay.popup, 'play');
  const ended = tick(at(), 9001);
  assert.equal(ended.popup, 'success');
  assert.equal(ended.verdicted, true);
});

test('Balance art: 3-segment rows, ticks at oy+0x44, cursor at oy+0x3a, 17-frame gauge, "10" readout', () => {
  const st = tick(play(6, { rng: () => 10 }), 0);
  const ops = renderMiniGame(st);
  const rows = ops.filter((o) => o.op === 'rect' && o.h === 1);
  assert.deepEqual(rows.map((o) => [o.x, o.y, o.w, o.color]), [
    [-0x3a, 0x43, 30, 0x660c0c], [-0x3a + 30, 0x43, 54, 0x515149], [-0x3a + 84, 0x43, 30, 0x660c0c],
    [-0x3a, 0x47, 30, 0x660c0c], [-0x3a + 30, 0x47, 54, 0x515149], [-0x3a + 84, 0x47, 30, 0x660c0c],
  ]);
  assert.deepEqual(ops.filter((o) => o.op === 'rect' && o.h === 3).map((o) => [o.x, o.y]), [[-0x3a, 0x44], [0x37, 0x44]]);
  const cursor = ops.find((o) => o.op === 'cursor');
  assert.deepEqual([cursor.x, cursor.y], [1, 0x3a]); // one +1 step already taken; y = oy+0x40−6
  const digits = ops.filter((o) => o.op === 'effectClip' && o.src === 'i/IMG_STIMER');
  assert.deepEqual(digits.map((o) => o.clipX / 7), [1, 0, 10]); // "10" + cell 10
  // draw order: digits → gauge → cursor → buttons (drawTimer then 0x67448/0x674e0)
  const order = ops.map((o) => o.op + (o.src ? `:${o.src}` : ''));
  assert.ok(order.indexOf('cursor:i/IMG_MINI_06') > order.indexOf('effectClip:i/IMG_MINI_06'));
  assert.ok(order.lastIndexOf('image:i/IMG_MINI_06_T') > order.indexOf('cursor:i/IMG_MINI_06'));
  // gauge frame = 17 + trunc(−17·rem/duration), 17 → 16 (0x66bc4..0x66c14)
  const g = (rem) => gaugeFrame({ durationMs: 10000, startMs: 0, accumMs: 10000 - rem, paused: true }, 0);
  assert.deepEqual([g(10000), g(9999), g(5000), g(1), g(0), g(-5)], [0, 1, 9, 16, 16, 16]);
});

/* ----------------------------------------------------------------- Timing - */
const mem = (st, o) => st.mem[o];

test('P2-TIMING-ANIMATION: the current glyph loops its 8 cells; each glyph keeps its OWN frame byte', () => {
  let st = play(8, { rng: () => 3 });
  const cells = [];
  for (let i = 0; i < 18; i += 1) {
    st = tick(st, 50 * (i + 1));
    cells.push(renderMiniGame(st).find((o) => o.op === 'sprite').cell);
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1]); // SP_drawSprite clamp → frame byte (0x66348)
  // staggered correct keys: glyph 0 keeps animating while glyph 1 starts at 0
  let s = play(8, { rng: () => 3 });
  s = key(s, 0x33); s = tick(s, 50);  // glyph 0: progress cell 0
  s = key(s, 0x33); s = tick(s, 100); // glyph 0: progress cell 1, glyph 1: cell 0
  let glyphs = renderMiniGame(s).filter((o) => o.op === 'sprite');
  assert.deepEqual(glyphs.slice(0, 4).map((o) => [o.x, o.action, o.cell]), [
    [glyphX(5, 0), 6, 0], [glyphX(5, 0), 24, 1], [glyphX(5, 1), 6, 0], [glyphX(5, 1), 24, 0],
  ]);
  s = tick(s, 150);                     // glyph 0 settles (frame 2 > 1), glyph 1 cell 1
  glyphs = renderMiniGame(s).filter((o) => o.op === 'sprite');
  assert.deepEqual(glyphs.slice(0, 4).map((o) => [o.x, o.action, o.cell]), [
    [glyphX(5, 0), 6, 0], [glyphX(5, 0), 25, 0], [glyphX(5, 1), 6, 0], [glyphX(5, 1), 24, 1],
  ]);
});

test('P2-TIMING-BASE-LAYER: flags 2..5 draw the 2·value base glyph UNDER the progress/settled overlay', () => {
  let st = play(4, { rng: () => 7 });
  st = key(st, 0x30); // wrong → flag 3
  const g0 = renderMiniGame(st).filter((o) => o.op === 'sprite' && o.x === glyphX(3, 0));
  assert.deepEqual(g0.map((o) => o.action), [14, 26]);
  st = tick(tick(tick(st, 50), 100), 150);
  const settled = renderMiniGame(st).filter((o) => o.op === 'sprite' && o.x === glyphX(3, 0));
  assert.deepEqual(settled.map((o) => o.action), [14, 27]);
});

test('Timing pressKey keeps its unbounded pos byte: keys during the round roll cost HP / clobber +0x56', () => {
  // slot 4 (len 3, penalty 2): the last glyph typed → two frames until the roll
  let st = play(4, { rng: () => 1 });
  for (let i = 0; i < 3; i += 1) st = key(st, 0x31);
  assert.equal(st.pos, 3);
  st = key(st, 0x31);                           // pos 3: cmd[3] = byte +0x4a = 0xff → a WRONG key
  assert.deepEqual([st.hp, st.pos, mem(st, 0x54)], [8, 4, 3]);
  st = tick(st, 50); st = tick(st, 100); st = tick(st, 150); // settle + createNum
  assert.equal(st.pos, 0, 'the round still rolls (flag[2] untouched)');
  assert.equal(st.hp, 8, 'the penalty stays');
  // slot 8 (len 5, penalty 4): the flag write at pos 5 IS the HP byte
  let s8 = play(8, { rng: () => 1 });
  for (let i = 0; i < 5; i += 1) s8 = key(s8, 0x31);
  s8 = key(s8, 0x39);                           // v 9 vs byte +0x4c (frame[0]=0) → wrong → HP 6, then flag[5] = 3 → HP 3
  assert.equal(mem(s8, TIMING_OFF.hp), 3);
  assert.equal(s8.hp, 3);
  assert.equal(mem(s8, TIMING_OFF.flag), 0, 'frame[5] = byte +0x51 = flag[0] cleared');
});

test('Timing: a success on a secs==0 frame is overwritten by the countdown failure (drawTimer after the glyph loop)', () => {
  const lastCommandTyped = () => {
    let st = play(4, { rng: () => 1 });
    st = { ...st, mem: st.mem.slice() };
    st.mem[TIMING_OFF.rounds] = 0; // last command on screen
    for (let i = 0; i < 3; i += 1) st = key(st, 0x31);
    return tick(tick(st, 50), 100);
  };
  const last = tick(lastCommandTyped(), 25000 - 999); // the settle frame rolls → SetPop(1), then secs 0 → SetPop(2) @0x660a0
  assert.equal(last.popup, 'failure');
  const inTime = tick(lastCommandTyped(), 25000 - 1000);
  assert.equal(inTime.popup, 'success');
});

test('P2-TC-01: the SetPop(1)→SetPop(2) settle frame banks TWO result-cue requests (createNum @0x65c40 + drawTimer @0x65d2c)', () => {
  const lastCommandTyped = () => {
    let st = play(4, { rng: () => 1 });
    st = { ...st, mem: st.mem.slice() };
    st.mem[TIMING_OFF.rounds] = 0; // last command on screen
    for (let i = 0; i < 3; i += 1) st = key(st, 0x31);
    return tick(tick(st, 50), 100);
  };
  // 999 ms remain: createNum rolls the final round → SetPop(1) @0x65d18, then
  // secs==0 → SetPop(2) @0x660a0. Both change the popup byte so both pass the
  // ldrsb/cmp/beq guard @0x65be0 and both reach the SM_PlayEff(0,0) arm
  // @0x65c10..0x65c18 (PlayEffSound @0x714f8 → MC_mdaPlay @0x7a60c →
  // clipPlaySoundEx @0x7dca0, no same-effect suppression in the dispatch).
  const last = tick(lastCommandTyped(), 25000 - 999);
  assert.equal(last.popup, 'failure');
  assert.equal(last.sfx, 'snd/S_EFF_00');
  assert.equal(displaySeconds(last.timer, last.nowMs), 0);
  assert.equal(last.sfxCount, 2, 'two changed SetPop(1|2) transitions bank two cue requests');
  const inTime = tick(lastCommandTyped(), 25000 - 1000);
  assert.equal(inTime.popup, 'success');
  assert.equal(inTime.sfx, 'snd/S_EFF_00');
  assert.equal(inTime.sfxCount, 1, 'a lone SetPop(1) banks one request');
});

test('P2-TC-02: a hidden-gap-sized clock sample fails the Timing countdown like the native live-clock draw (MC_knlCurrentTime @0x79b6c)', () => {
  let st = play(4, { rng: () => 1 });
  st = tick(st, 5000);
  assert.equal(st.popup, 'play');
  assert.equal(displaySeconds(st.timer, 5000), 20);
  const fork = (s) => ({ ...s, mem: s.mem.slice(), timer: s.timer.clone() });
  // The uncharged first resumed slice keeps playing (the pre-fix host shape).
  const resumed = tick(fork(st), 5050);
  assert.equal(resumed.popup, 'play');
  assert.equal(displaySeconds(resumed.timer, 5050), 19);
  // The native first returned frame samples the live wall clock (drawTimer
  // @0x660b8/@0x660dc): +30 s hidden puts the sample past the deadline, so
  // secs==0 takes the SetPop(2) failure arm @0x65fb8→@0x660a0.
  const wallSample = tick(fork(st), 35000);
  assert.equal(displaySeconds(wallSample.timer, 35000), 0);
  assert.equal(wallSample.popup, 'failure');
});

test('Timing HP bar / keypad frame / panel blend (0x64da0, 0x66390, 0x661a4)', () => {
  let st = play(4, { rng: () => 1 });
  st = key(st, 0x30); st = key(st, 0x30); st = key(st, 0x30); // HP 10 → 4
  const ops = renderMiniGame(tick(st, 50));
  const fill = ops.filter((o) => o.op === 'rect' && o.color === 0x510808)[0];
  assert.equal(fill.w, 29, 'trunc(4·74/10) = 29 (smull), never rounded to 30');
  assert.deepEqual(ops.filter((o) => o.op === 'strokeRect').map((o) => [o.x, o.y, o.w, o.h, o.color]), [
    [-0x5f, -0x5a, 0x4c, 5, 0x161616], [-0x30, -0x46, 0x61, 0x78, 0x373737],
  ]);
  assert.equal(ops.find((o) => o.src === 'i/IMG_MINI_04').blendMode, 3);
});

/* ----------------------------------------------------------------- Puzzle - */
test('P2-PUZZLE-RECOVERY: 2 → 1 → 0 with held cleared on the cmd-1 frame (a pick-up there is lost)', () => {
  let st = play(7, {});
  st = tick(key(st, KEY.OK), 50);   // pick up cell 0
  st = tick(key(st, KEY.RIGHT), 100);
  st = key(st, KEY.OK);              // swap command
  assert.equal(st.swapCmd, 2);
  st = tick(st, 150);                // swap frame
  assert.deepEqual([st.swapCmd, st.held], [1, -1]);
  assert.deepEqual(st.tiles.slice(0, 2), [5, 3]);
  st = key(st, KEY.OK);              // immediate re-pick on the cmd-1 frame
  assert.equal(st.held, 1);
  st = tick(st, 200);                // 0x668f8..0x66904 again
  assert.deepEqual([st.swapCmd, st.held], [0, -1], 'the re-pick is cleared natively');
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'fillBlend' && o.mode === 4).length, 0, 'no cursor on the cmd-1 frame');
  st = tick(st, 250);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'fillBlend' && o.mode === 4).length, 8);
});

/* -------------------------------------------------------------------- Ana - */
test('P2-ANA-SPIN-RENDER: cells 0,1,2 then a blank settle frame; the cursor row strip is replaced; marks stay', () => {
  let st = play(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  st = key(st, KEY.RIGHT);
  const seen = [];
  for (let i = 0; i < 5; i += 1) {
    st = tick(st, 50 * (i + 1));
    const ops = renderMiniGame(st);
    seen.push({
      sprite: ops.find((o) => o.op === 'sprite')?.cell ?? null,
      row0: ops.some((o) => o.op === 'imageClip' && o.y === -0x18),
      marks: ops.filter((o) => o.op === 'image').length,
    });
  }
  assert.deepEqual(seen, [
    { sprite: 0, row0: false, marks: 2 }, { sprite: 1, row0: false, marks: 2 }, { sprite: 2, row0: false, marks: 2 },
    { sprite: null, row0: false, marks: 2 }, // frame 3 ≥ max 3: settle (0x67940), strip still skipped this frame
    { sprite: null, row0: true, marks: 2 },
  ]);
  const clip = renderMiniGame(st).find((o) => o.op === 'imageClip' && o.y === -0x18);
  assert.deepEqual([clip.w, clip.h, clip.clipX], [10, 12, 10]);
});

/* ------------------------------------------------------------------- Digi - */
test('P2-DIGI-PRESS-PHASE: the flash is drawn by exactly ONE frame; OK flash + result card share the verdict frame', () => {
  let st = play(2, {});
  st = key(st, 0x39);
  st = tick(st, 50);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'pressFlash').length, 1);
  st = tick(st, 100);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'pressFlash').length, 0);
  st = key(key(st, 0x36), 0x31);
  st = key(st, KEY.OK);
  assert.equal(st.popup, 'play', 'KeyProc only raises flag [5] (0x6848c)');
  st = tick(st, 150);
  assert.equal(st.popup, 'success');
  const plan = describeRoP2MinigameDraw(st, {});
  assert.ok(plan.draws.some((d) => d.op === 'pressFlash' && d.digit === 0x64), 'OK flash in the verdict frame');
  assert.equal(plan.draws.at(-1).op, 'popup');
  st = tick(st, 200);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'pressFlash').length, 0, 'never again under the card');
});

/* ----------------------------------------------------------------- popups - */
test('DrawPopUp result card: title y+0x11, divider y+0x1e of the card (0x657d0/0x657d4)', () => {
  let st = tick(key(play(2, {}), KEY.OK), 50);
  const pop = describeRoP2MinigameDraw(st, {}).draws.at(-1);
  assert.deepEqual([pop.y, pop.titleY, pop.dividerY], [200 - 0x24, 200 - 0x24 + 0x11, 200 - 0x24 + 0x1e]);
});

test('NOKEY (−9999) is returned on by KeyProc before any dispatch (0x67fb8)', () => {
  const st = play(8, { rng: () => 0 });
  const after = stepMiniGame(st, NOKEY).state;
  assert.deepEqual([after.hp, after.pos, after.flags[0]], [10, 0, 1]);
});

/* ---------------------------------------------------------------- painter - */
/** A tiny RGBA software context (get/putImageData) for the exact 565 paths. */
function pixelCtx(w, h, rgb) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = 255; }
  const ctx = {
    canvas: { width: w, height: h }, globalAlpha: 1, fillStyle: '#000',
    save() {}, restore() {},
    getImageData(x, y, cw, ch) {
      const out = new Uint8ClampedArray(cw * ch * 4);
      for (let yy = 0; yy < ch; yy += 1) out.set(data.subarray(((y + yy) * w + x) * 4, ((y + yy) * w + x + cw) * 4), yy * cw * 4);
      return { data: out, width: cw, height: ch };
    },
    putImageData(img, x, y) {
      for (let yy = 0; yy < img.height; yy += 1) data.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), ((y + yy) * w + x) * 4);
    },
    fillRect() { throw new Error('opaque fillRect not expected'); },
    drawImage() { throw new Error('plain blit not expected'); },
  };
  const px = (x, y) => [...data.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  return { ctx, px };
}
const up5 = (v) => (v << 3) | (v >> 2);
const up6 = (v) => (v << 2) | (v >> 4);

test('fillBlend = DM_FillRectBlendingRGB 565 arm (0x33c48): table lookup per channel, top-5 green, opaque', () => {
  const dst = [up5(10), up6(40), up5(20)];
  const { ctx, px } = pixelCtx(240, 400, dst);
  const plan = { kind: 'rop2-minigame', slot: 7, family: 'Puzzle', popup: 'play', origin: { ox: 120, oy: 200 }, draws: [
    { op: 'fillBlend', x: -0x44, y: -0x53, w: 34, h: 34, mode: 3, rgb: 0x717171, ox: 120, oy: 200 },
  ] };
  paintRoP2Minigame(ctx, plan, {});
  const s5 = 0x71 >> 3;
  const want = [up5(effectBlendTableValue(3, s5, 10)), up6((effectBlendTableValue(3, s5, 40 >> 1) << 1) & 0x3f), up5(effectBlendTableValue(3, s5, 20))];
  assert.deepEqual(px(52, 117), want);
  assert.deepEqual(px(52 + 33, 117 + 33), want, 'the full 34×34 cell');
  assert.deepEqual(px(52 + 34, 117), dst, 'nothing outside');
});

test('P2-DIGI-SCREEN-BLEND: blend-4 clips go through the 565 blending leaf (screen), not source-over', () => {
  const dst = [up5(4), up6(8), up5(2)];
  const { ctx, px } = pixelCtx(240, 400, dst);
  const src = { width: 108, height: 16, px: new Uint8ClampedArray(108 * 16 * 4) };
  for (let i = 0; i < 108 * 16; i += 1) src.px.set([up5(16), up6(32), up5(8), 255], i * 4);
  const plan = { kind: 'rop2-minigame', slot: 2, family: 'Digi', popup: 'play', origin: { ox: 120, oy: 200 }, draws: [
    { op: 'imageClip', src: 'i/IMG_MINI_02', child: 6, anchor: 9, mirror: 0x10, rot: 0, blendMode: 4, alpha255: 0xff, x: 13, y: -48, clipX: 0, clipY: 0, w: 12, h: 16, ox: 120, oy: 200 },
  ] };
  const audit = paintRoP2Minigame(ctx, plan, { images: { 'i/IMG_MINI_02': [null, null, null, null, null, null, src] } });
  assert.equal(audit.images[0].how, 'exact');
  const want = [up5(effectBlendTableValue(4, 16, 4)), up6((effectBlendTableValue(4, 16, 4) << 1) & 0x3f), up5(effectBlendTableValue(4, 8, 2))];
  assert.deepEqual(px(133, 152), want);
  assert.notDeepEqual(px(133, 152), [up5(16), up6(32), up5(8)], 'not an opaque copy of the source');
  assert.deepEqual(px(133 + 12, 152), dst, 'exactly 12 px wide');
});

/* --------------------------------------------- the shared strip fade -- */
// HUD-04 / S04-01: MiniGame_Render calls the SAME GameFrame_drawUI @0x42b0c
// (@0x686f0), which reads the SHARED _iSpaceFrm byte and steps it once per
// call. Cursor_doingOkKey @0x30e2c-@0x30e34 arms 4 inside Map_drawMap @0x45858,
// and the confirming GameFrame_Render immediately calls drawUI @0x4585c (alpha
// 95, storing 3 @0x42c8c-@0x42c90). EventMgr frames never call drawUI, so the
// first four minigame frames paint 135/175/215/255.
const ASSETS2 = resolve(ROOT, 'public', 'assets2');
const readJson2 = (name) => JSON.parse(readFileSync(resolve(ASSETS2, name), 'utf8'));
async function bootPack2Mini() {
  if (!existsSync(resolve(ASSETS2, 'manifest.json'))) throw new Error('assets2 must be staged (no silent skip)');
  const manifestJson = readJson2('manifest.json');
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {},
    roundRect() {}, fillText() {}, fillRect() {}, drawImage() {},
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
  return createRoP2Boot({ renderer, fetchJson: async (n) => readJson2(n), href: 'http://localhost/?game=2' });
}
function drainSession(s, { park = false } = {}) {
  for (let n = 0; n < 6000; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === null && s.funcQueue.length === 0) return;
    if (s.wait === 'minigame' || s.wait === 'gameover' || s.wait === 'credits') {
      if (park || s.wait !== 'minigame') return;
    }
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  throw new Error('drain exceeded 6000 steps');
}
function fakeMiniAssets() {
  const images = {};
  for (const [name, sizes] of Object.entries(ART_CHILD_SIZES)) {
    images[name] = sizes.map(([w, h], i) => ({ width: w, height: h, __name: name, __child: i }));
  }
  images['i/IMG_SPACE'] = [{ width: 240, height: 24, __name: 'i/IMG_SPACE', __child: 0 }];
  images['i/IMG_TIMER'] = [{ width: 99, height: 13, __name: 'i/IMG_TIMER', __child: 0 }];
  return { images, banks: images, sprites: {}, spriteImages: {}, texts: { 't/T_MINI': true } };
}
function alphaCtx(seen) {
  const paint = { globalAlpha: 1, fillStyle: '#000' };
  const c = {
    save: () => {}, restore: () => {}, beginPath: () => {}, fill: () => {}, stroke: () => {},
    moveTo: () => {}, lineTo: () => {}, roundRect: () => {}, rect: () => {}, fillRect: () => {},
    drawImage: (img, ...rest) => seen.push([(img && img.__name) || 'surface', paint.globalAlpha, ...rest]),
    translate: () => {}, rotate: () => {}, scale: () => {},
  };
  Object.defineProperty(c, 'globalAlpha', { get: () => paint.globalAlpha, set: (v) => { paint.globalAlpha = v; } });
  Object.defineProperty(c, 'fillStyle', { get: () => paint.fillStyle, set: (v) => { paint.fillStyle = v; } });
  return c;
}

test('P2-MINI-HUD-FADE: confirming room OK paints 95 and minigame frames run 135/175/215/255', requiresNative, async () => {
  const { word } = elf();
  assert.equal(word(0x30e2c), 0xe3a02004, 'Cursor_doingOkKey arms _iSpaceFrm = 4 on accept');
  assert.equal(word(0x45858), 0xeb006612, 'GameFrame_Render calls Map_drawMap (@0x5f0a8) before drawUI');
  assert.equal(word(0x4585c), 0xebfff4aa, 'GameFrame_Render immediately calls GameFrame_drawUI (@0x42b0c)');
  assert.equal(word(0x686f0), 0xebff6905, 'MiniGame_Render calls the shared drawUI @0x42b0c');
  assert.equal(word(0x42c8c), 0xc2433001, 'drawUI steps the byte once per call (subgt)');
  assert.equal(word(0x42c90), 0xc5c93000, '... and stores it back (strbgt)');
  // the real route: scene 93 door event 2 accepts OK and hands to scene 92 slot 8
  const boot = await bootPack2Mini();
  const s = boot.session;
  boot.enterScene(93);
  drainSession(s);
  assert.equal(s.wait, null, 'scene 93 settles to idle');
  assert.equal(s.dispatchEvent(2, 2), true, 'door event 2 accepts the OK');
  boot.noteSpaceFlash(); // the host arm (app.js mirrors Cursor_doingOkKey @0x30e34)
  const okRoom = await boot.renderRoom({ frameOwnerHold: true });
  assert.equal(okRoom.drawUI.alpha255, 95, 'confirming GameFrame_Render @0x4585c paints alpha 95');
  drainSession(s, { park: true });
  assert.equal(s.wait, 'minigame');
  assert.equal(s.pendingRequest.slot, 8);
  assert.equal(boot.spaceFlashFrames(), 4, 'EventMgr frames never call drawUI: room-OK decrement debt stays pending until next drawUI');
  // Drive four rendered minigame frames through the real app.js host (mountRoP2Minigame + rop2GameSlice + paintRoP2MiniFrame):
  const appSrc = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const seen = [];
  const host = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    customRenderer: { ctx: alphaCtx(seen) },
    customBoot: boot,
    artDelivery: 'deferred',
    initialPumpTs: 1000,
  });
  host.mount();
  await host.deliverArt(fakeMiniAssets());
  const paintAlphas = [];
  const planAlphas = [];
  let ts = 1000;
  for (let k = 0; k < 4; k += 1) {
    seen.length = 0;
    ts += 50;
    host.pump(ts);
    const audit = JSON.parse(host.canvas.dataset.rop2MiniPaint);
    assert.ok(audit, `minigame frame ${k}: painted`);
    const frameStripDraws = seen.filter((e) => e[0] === 'i/IMG_SPACE').map((e) => e[1]);
    assert.equal(frameStripDraws.length, 2, `minigame frame ${k}: top and bottom strips drawn`);
    paintAlphas.push(...frameStripDraws);
    planAlphas.push(...frameStripDraws.map((a) => Math.round(a * 255)));
  }
  assert.deepEqual(planAlphas, [135, 135, 175, 175, 215, 215, 255, 255], 'the first four minigame frames run 135/175/215/255 after room OK 95');
  assert.deepEqual(paintAlphas, planAlphas.map((a) => a / 255), 'both blits ride at the live alpha on every frame');
  assert.equal(boot.spaceFlashFrames(), 0, 'consumed: nothing leaks a stale flash into the returning room (steady 255 by the pinned formula)');
});

test('P2-MINI-HUD-FADE-HOST: minigame frame steps spaceFlash per rendered frame, not per raw game slice or rAF repaint (MiniGame_Render @0x686f0 -> GameFrame_drawUI @0x42c80)', async () => {
  const appSrc = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  assert.match(appSrc, /spaceFrm:\s*spaceFrm\s*\?\?\s*0,/,
    'the minigame feed passes the retained pre-decrement frame counter into describeRoP2MinigameDraw');
  assert.match(appSrc, /rop2Mini\.lastDrawnSlice\s*!==\s*currentSlice[\s\S]*?rop2\?\.stepSpaceFlash\?\.\(\)/,
    'paintRoP2MiniFrame steps spaceFlash only when a new game slice is rendered');
  assert.match(appSrc, /if \(rop2Mini\.artPending\) return;/,
    'rop2GameSlice does not consume render steps while art is pending');

  // Multiple paints without game slices retain the same alpha across repeated browser rAF repaints
  const boot = await bootPack2Mini();
  boot.noteSpaceFlash();
  assert.equal(boot.spaceFlashFrames(), 4);
  const mg = createMiniGame(8, boot.session.minigameCreateCtx(8));
  const assets = fakeMiniAssets();
  const seenAlphas = [];
  for (let rep = 0; rep < 5; rep += 1) {
    const plan = describeRoP2MinigameDraw(mg, { spaceFrm: boot.spaceFlashFrames() });
    paintRoP2Minigame(alphaCtx([]), plan, assets);
    seenAlphas.push(boot.spaceFlashFrames());
  }
  assert.deepEqual(seenAlphas, [4, 4, 4, 4, 4], 'repeated browser repaints without a game slice do not consume space flash');

  // Actual mount/pump/slice/painter ordering test:
  // Evaluates actual mountRoP2Minigame, deferred-art completion, rop2Pump, rop2GameSlice, and paintRoP2MiniFrame (GameFrame_drawUI @0x42ba0-0x42c90)
  function createTestHostContext({ initialSpaceFrm = 4, src = appSrc, artDelivery = 'deferred' } = {}) {
    let sf = initialSpaceFrm;
    const seenDraws = [];
    const ctx = alphaCtx(seenDraws);
    const renderer = { ctx };
    const session = new RoP2GameSession({
      maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK, clearCount: 0,
    });
    session.pendingRequest = { type: 'minigame', slot: 8 };
    session.wait = 'minigame';

    const host = createRealRoP2HostContext({
      src,
      session,
      customRenderer: renderer,
      customBoot: {
        spaceFlashFrames: () => sf,
        stepSpaceFlash: () => { if (sf > 0) sf -= 1; return sf; },
      },
      artDelivery,
      initialPumpTs: 1000,
    });

    const lastAlpha = () => {
      if (host.canvas.dataset.rop2MiniArt === 'pending') return null;
      const spaceDraws = seenDraws.filter((e) => e[0] === 'i/IMG_SPACE');
      if (spaceDraws.length === 0) return null;
      return Math.round(spaceDraws[spaceDraws.length - 1][1] * 255);
    };

    return {
      host,
      spaceFlashFrames: () => sf,
      lastAlpha,
      seenDraws,
    };
  }

  // 1. Two pending-art slices occur while art is loading:
  const t1 = createTestHostContext({ initialSpaceFrm: 4, artDelivery: 'deferred' });
  t1.host.mount();
  t1.host.slice();
  t1.host.slice();
  assert.equal(t1.spaceFlashFrames(), 4, 'pending art slices do not consume flash counter');
  t1.host.paint();
  assert.equal(t1.lastAlpha(), null, 'paint skipped while art is pending');

  // 2. Art delivered, then 100 ms pump intervals (two slices before first drawable paint, two slices per paint):
  await t1.host.deliverArt(assets);
  const alphasAt100ms = [];
  let ts = 1000;
  for (let pump = 0; pump < 5; pump++) {
    ts += 100;
    t1.host.pump(ts);
    alphasAt100ms.push(t1.lastAlpha());
  }
  assert.deepEqual(alphasAt100ms, [95, 135, 175, 215, 255],
    'two slices before first drawable paint still yields pre-decrement 95, then 135, 175, 215, 255 at 100ms pump intervals');
  assert.equal(t1.spaceFlashFrames(), 0, 'fully consumed to 0 after fade ramp');

  // 3. Early paint before any slices run + repeated early paint:
  const t2 = createTestHostContext({ initialSpaceFrm: 4, artDelivery: 'immediate' });
  await t2.host.mount();
  t2.host.getMini().art = assets;
  t2.host.paint();
  assert.equal(t2.lastAlpha(), 95, 'early paint draws pre-decrement 95 on its first call (GameFrame_drawUI @0x42ba0)');
  assert.equal(t2.spaceFlashFrames(), 3, 'stores counter 3 (@0x42c90)');
  t2.host.paint();
  assert.equal(t2.lastAlpha(), 95, 'repeated early paint retains 95 across repaints without new slice');
  assert.equal(t2.spaceFlashFrames(), 3, 'counter remains 3');
  const earlyThenSlices = [];
  for (let f = 0; f < 4; f++) {
    t2.host.slice();
    t2.host.paint();
    earlyThenSlices.push(t2.lastAlpha());
  }
  assert.deepEqual(earlyThenSlices, [135, 175, 215, 255], 'subsequent sliced frames proceed through 135, 175, 215, 255 without repeating 95');

  // 4. Repeated browser repaints on the same slice:
  const t3 = createTestHostContext({ initialSpaceFrm: 4, artDelivery: 'immediate' });
  await t3.host.mount();
  t3.host.getMini().art = assets;
  t3.host.slice();
  const repeatedOnSlice = [];
  for (let rep = 0; rep < 5; rep++) {
    t3.host.paint();
    repeatedOnSlice.push(t3.lastAlpha());
  }
  assert.deepEqual(repeatedOnSlice, [95, 95, 95, 95, 95], 'repeated paints on same slice retain pre-decrement 95');
  assert.equal(t3.spaceFlashFrames(), 3, 'counter consumed only once for the frame');

  // 5. Memory-only mutation: restoring blind counter consumption in the real rop2GameSlice (when slices>0)
  // produces actual HUD [135, 255, 255, 255, 255], failing deepEqual against [95, 135, 175, 215, 255]
  const mutantAppSrc = appSrc.replace(
    'rop2Mini.slices = (rop2Mini.slices ?? 0) + 1;',
    'if (rop2Mini.slices > 0) rop2?.stepSpaceFlash?.();\n        rop2Mini.slices = (rop2Mini.slices ?? 0) + 1;'
  );
  const tMut = createTestHostContext({ initialSpaceFrm: 4, src: mutantAppSrc, artDelivery: 'deferred' });
  tMut.host.mount();
  await tMut.host.deliverArt(assets);
  const mutantAlphas = [];
  let tsM = 1000;
  for (let pump = 0; pump < 5; pump++) {
    tsM += 100;
    tMut.host.pump(tsM);
    mutantAlphas.push(tMut.lastAlpha());
  }
  assert.deepEqual(mutantAlphas, [95, 175, 255, 255, 255], 'mutant with blind slice consumption burns two flash frames per rendered slice after the first');
});

/* ------------------------------------------------------------------- host - */
test('P2-MTC-01: the host charges uncapped stall wall time into the minigame ctx clock under PLAY', () => {
  // MiniGame_Timing_drawTimer's running arm @0x660b0-0x660dc samples
  // MC_knlCurrentTime TWICE per draw (wall clock, no cap): a 1000 ms
  // foreground stall sheds nothing natively. The ctx model
  // (displaySeconds/remainingMs from the fed nowMs) is arithmetically exact;
  // only the host feed was capped (50 ms slices of a 250 ms-clamped pump),
  // so the MFX-001 spillover rides rop2Mini.clockMs while PLAY is up.
  const appSrc = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  assert.match(appSrc, /} else if \(rop2Mini\) \{[\s\S]{0,200}?rop2Mini\.clockMs \+= sliceMs;/,
    'the admitted frame interval rides the ctx clock feed');
  // S18-R3-02: the per-slot drawTimer samples the Render clock (after
  // Process/KeyProc), so the frame-head clock feed and the PLAY advance now
  // differ by the Process/Render span of the same frame.
  assert.match(appSrc, /rop2MiniStep\(\{ type: 'tick', nowMs: rop2Mini\.clockMs \+ Math\.max\(0, Math\.floor\(Date\.now\(\) - frameHeadAt\)\), frames: 1 \}\);/,
    'the per-slot renderer ticks with the Render-time clock sample');
  // MiniGame_Timing_drawTimer 0x660b8/0x660dc and GameFrame_getCurRemainTime
  // 0x43094 read wall time without capping a delayed callback. Exercise the
  // real Process+paint path instead of bounding the distance between strings.
  const host = timedHost({ slot: 8, start: 1000, head: 1050 });
  host.frame();
  host.now = 3050;
  host.frame(2000);
  assert.equal(host.state.nowMs, 3050, 'ctx retains the full 2000 ms stall');
  assert.equal(host.state.popup, 'play');
  assert.equal(host.session.game.timer2.elapsedMs, 102050, 'chapter charges the same uncapped stall');
  assert.equal(host.session.game.playTimeMs, 102050, 'playtime charges the same uncapped stall');
  assert.doesNotMatch(appSrc, /rop2ChargeStallSpillover/, 'no capped spillover branch remains');
});

test('P2-MTC-01 launch sites: shipped content mounts Timing slots 4 (scene 41) and 8 (scene 92)', () => {
  // Reachability anchor for the countdown fix: scene 41 chunk 12 runs
  // op20 [4,255] and scene 92 chunk 0 runs op20 [8,255] (raw operand bytes;
  // room 13/37 in the verify report's regenerated maps.json numbering).
  const mapsFile = resolve(ROOT, 'public/assets2/maps.json');
  if (!existsSync(mapsFile)) return;
  const mapsJson = JSON.parse(readFileSync(mapsFile, 'utf8'));
  const op20Of = (sceneId, chunkId) => {
    const scene = mapsJson.scenes.find((s) => s.id === sceneId);
    const chunk = scene.functions.chunks.find((c) => c.id === chunkId);
    const ins = decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId });
    return ins.find((i) => i.opcode === 20);
  };
  assert.deepEqual([...op20Of(41, 12).operands], [4, 255]);
  assert.deepEqual([...op20Of(92, 0).operands], [8, 255]);
});

test('P2-MINI-KEY-LATCH: the real app.js host keeps ONE key per frame (MiniGame_KeyPressed @0x640d4)', async () => {
  const { extractInputHost, inputHostHarness } = await import('../tools/rop-audit/rop2-input-fast-audit.mjs');
  const host = extractInputHost(readFileSync(resolve(ROOT, 'src/app.js'), 'utf8'));
  const h = inputHostHarness(host, rules);
  const start = () => stepMiniGame(createMiniGame(2, { nowMs: 0 }), KEY.OK).state;
  h.reset(start());
  h.key('9'); h.key('6');                 // two keydowns before one frame
  assert.deepEqual(h.state().digits, [-1, -1, -1], 'nothing applied before the frame');
  h.frame();
  assert.deepEqual(h.state().digits, [9, -1, -1], 'only the first latched key survives');
  h.key('6'); h.frame();
  assert.deepEqual(h.state().digits, [9, 6, -1]);
});

/* --------------------------------- ANA-01 / P2-BALPUZ-01: the popup arrow
 * blinks on the GLOBAL MainFrame[0], not a per-mount counter.
 * EventMgr_drawDnArrow @0x39ec4 samples the live word every call
 * (bl MainFrame_Get @0x2e61c + ldr r2,[r0] @0x39edc; %10 via smull
 * @0x39ee0/magic 0x66666667 @0x39f4c, visible iff <= 4 @0x39efc), and
 * LoadMiniGame @0x67ce0 / LoadRes / Initialize / SetPop never reset it —
 * the phase continues across the mount. MainFrame_Process @0x5bf9c steps
 * it every main-loop frame (timerCB @0x68c80 calls Process before Render)
 * with old > 1000 -> 0 (cmp #0x3e8 @0x5bfac). */
test('ANA-01/P2-BALPUZ-01: createMiniGame seeds the popup blink from the live MainFrame[0]', () => {
  const ana = createMiniGame(1, { answer: [1, 2, 3, 4], nowMs: 0, gameFrameCount: 7 });
  assert.equal(ana.frameCount, 7, 'Ana slot 1 inherits the mount-time counter');
  const puzzle = createMiniGame(7, { nowMs: 0, gameFrameCount: 123 });
  assert.equal(puzzle.frameCount, 123, 'Puzzle slot 7 inherits the mount-time counter');
  const balance = createMiniGame(6, { rng: () => 0, nowMs: 0, gameFrameCount: 1001 });
  assert.equal(balance.frameCount, 1001, 'Balance slot 6 inherits the mount-time counter');
  assert.equal(createMiniGame(7, { nowMs: 0 }).frameCount, 0, 'an unseeded mount still starts at 0');
});

test('ANA-01: the minigame frame counter wraps >1000 -> 0 (MainFrame_Process @0x5bf9c parity)', () => {
  let st = createMiniGame(7, { nowMs: 0, gameFrameCount: 1000 });
  st = stepMiniGame(st, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(st.frameCount, 1001);
  st = stepMiniGame(st, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(st.frameCount, 0, 'old > 1000 wraps to 0, like stepMainFrame');
  st = stepMiniGame(st, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(st.frameCount, 1);
});

test('ANA-01/P2-BALPUZ-01: the popup arrow blinks on the LIVE session counter (%10<=4 @0x39efc)', () => {
  // Mount slot 1 with session frame 7, advance one frame: native MainFrame
  // is 8 -> 8%10=8 > 4 -> hidden; the per-mount counter showed it (1%10<=4).
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  for (let i = 0; i < 7; i += 1) s.stepMainFrame();
  assert.equal(s.gameFrameCount, 7);
  assert.equal(s.minigameCreateCtx(1).gameFrameCount, 7, 'the mount ctx carries the live counter');
  let mg = createMiniGame(1, { ...s.minigameCreateCtx(1), nowMs: 0 });
  assert.equal(mg.frameCount, 7, 'the mount inherits the live counter');
  s.stepMainFrame();
  mg = stepMiniGame(mg, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(s.gameFrameCount, 8);
  assert.equal(mg.frameCount, 8, 'seeded counter stays in lockstep with the session');
  const popupOf = (state, env) => describeRoP2MinigameDraw(state, env).draws.find((d) => d.op === 'popup');
  assert.equal(popupOf(mg, { gameFrameCount: s.gameFrameCount }).arrow.visible, false, '8%10=8 > 4: hidden like the original');
  assert.equal(popupOf(mg, { gameFrameCount: 3 }).arrow.visible, true, '3%10<=4: visible');
  assert.equal(popupOf(mg, {}).arrow.visible, false, 'the seeded local count drives the blink when the host feeds nothing');
  // The live feed overrides a stale local count (done-dwell: local ticks
  // stop while MainFrame_Process keeps stepping).
  const stale = { ...mg, frameCount: 1 };
  assert.equal(popupOf(stale, { gameFrameCount: 8 }).arrow.visible, false, 'live 8 wins over stale local 1');
});

test('ANA-01-HOST: paintRoP2MiniFrame feeds the live MainFrame counter into the popup plan', () => {
  const appSrc = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  assert.match(appSrc, /gameFrameCount: rop2\.session\?\.gameFrameCount/,
    'the minigame paint feed reads the live session counter into describeRoP2MinigameDraw');
});

/* --------------------------------- DGI-001: the generated answers draw
 * from the native UM_Random ring, not an LCG.
 * UM_Random @0x75e6c: 31-word ring @[0x8d4e4,0x8d560), front *0x8d560 =
 * 0x8d4f0 (idx 3), rear *0x8d564 = 0x8d4e4 (idx 0), step *front += *rear
 * (0x75e9c add / 0x75ea0 str), out = sum>>1 (0x75ea8 lsr); both pointers
 * wrap at end *0x8bc78 = 0x8d560 back to base *0x8bc7c = 0x8d4e4.
 * UM_Rand(lo,hi) @0x75ef0 = lo + raw%(hi-lo+1) via __aeabi_uidivmod
 * (0x75f00 rsb / 0x75f04 add / 0x75f08 bl / 0x75f0c add). No seed routine
 * exists (no Srand/Seed symbol; only UM_Rand calls UM_Random) — the
 * stream is fixed from process start. All vectors below were executed
 * from the shipped words on Unicorn (pristine state). */
const RO_P2_RNG_VECTORS = Object.freeze({
  raw8: Object.freeze([0x7be9c1bd, 0x088aa102, 0x3d38509b, 0x746b9fbe, 0x2d04417f, 0x775d4351, 0x53c48d96, 0x02b26e0b]),
  r19x8: Object.freeze([7, 1, 2, 9, 2, 4, 1, 8]),
  camPairs: Object.freeze([[-2, 2], [-4, 5], [-4, 4], [-5, 1]]), // 4x [UM_Rand(-5,0), UM_Rand(-5,5)]
  bal: Object.freeze([-7, -4, -6, -2]), // 4x UM_Rand(-10,10)
  tim: Object.freeze([9, 6, 7, 2, 7, 9]), // 6x UM_Rand(0,11)
  wrapRaw24: Object.freeze([0x3a6ab4bf, 0x3c4bc289, 0x2657a9a9, 0x4e68589b, 0x09648aa6, 0x3fc489bb, 0x1c1b715c, 0x054e4c63, 0x484f2abd, 0x5953c1f8, 0x79b9ec22, 0x75536c3d]), // raw[24:36]: front wraps at draw 28
  ana: Object.freeze([1, 0, 1, 2]),
  digi: Object.freeze([2, 4, 1]),
});
const freshRoP2Rng = () => new RoP2GameSession({
  maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: ROP2_PACK, clearCount: 0,
}).rng;

test('P2-DIGI-ANSWER-STREAM: pristine answers match the executed ring (Ana [1,0,1,2], Digi [2,4,1])', () => {
  // Reached via scene 49 chunk 15 off 85 op71[50,0,1] (switch-50 tail:
  // bl Ana_CreateNumber @0x41c90 then b Digi_CreateNumber @0x41c98) and
  // consumed at chunk 16 off 9 op20[3,1] (Digi) / scene 51 op20[1,0] (Ana).
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.ensureRop2Answers();
  assert.deepEqual([...s.game.analogKey0], [...RO_P2_RNG_VECTORS.ana], 'Ana_CreateNumber @0x64b34 on the pristine ring');
  assert.deepEqual([...s.game.digitKey0], [...RO_P2_RNG_VECTORS.digi], 'Digi_CreateNumber @0x64ca4 on the pristine ring');
});

test('P2-UMRAND-STREAM: the session RNG replays the executed UM_Rand vectors (raw + ranges + wrap)', () => {
  const raw = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 8 }, () => raw.next()), [...RO_P2_RNG_VECTORS.raw8], 'UM_Random @0x75e6c raw words');
  const r19 = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 8 }, () => r19(1, 9)), [...RO_P2_RNG_VECTORS.r19x8]);
  const cam = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 4 }, () => [cam(-5, 0), cam(-5, 5)]), RO_P2_RNG_VECTORS.camPairs.map((p) => [...p]), 'Map_procCamera shake pair @0x60b18/@0x60b2c');
  const bal = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 4 }, () => bal(-10, 10)), [...RO_P2_RNG_VECTORS.bal], 'MiniGame_Initialize @0x67ab8 (slots 6/9)');
  const tim = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 6 }, () => tim(0, 11)), [...RO_P2_RNG_VECTORS.tim], 'Timing_createNum @0x65c88 (0,11)');
  const wrap = freshRoP2Rng();
  for (let i = 0; i < 24; i += 1) wrap.next();
  assert.deepEqual(Array.from({ length: 12 }, () => wrap.next()), [...RO_P2_RNG_VECTORS.wrapRaw24], 'raw[24:36]: the front wrap at draw 28');
});

test('P2-UMRAND-NATIVE-WORDS: ring mechanics, mapping and init table pinned to the shipped words', requiresNative, async () => {
  const { word } = elf();
  assert.equal(word(0x75e9c), 0xe0870000, '*front += *rear @0x75e9c');
  assert.equal(word(0x75ea0), 0xe4820004, 'store + front++ @0x75ea0');
  assert.equal(word(0x75ea8), 0xe1a000a0, 'out = sum>>1 @0x75ea8');
  assert.equal(word(0x75f00), 0xe0641005, 'span rsb @0x75f00');
  assert.equal(word(0x75f04), 0xe2811001, 'span +1 @0x75f04');
  assert.equal(word(0x75f08), 0xeb002f92, 'bl __aeabi_uidivmod @0x75f08');
  assert.equal(word(0x75f0c), 0xe0810004, 'lo + rem @0x75f0c');
  assert.equal(word(0x8d560), 0x8d4f0, 'front init idx 3');
  assert.equal(word(0x8d564), 0x8d4e4, 'rear init idx 0');
  assert.equal(word(0x8bc78), 0x8d560, 'ring end');
  assert.equal(word(0x8bc7c), 0x8d4e4, 'ring base');
  const { PACK2_NATIVE_RANDOM_INITIAL } = await import('../src/game/rop2/native-random.js');
  assert.deepEqual([...PACK2_NATIVE_RANDOM_INITIAL],
    Array.from({ length: 31 }, (_, i) => word(0x8d4e4 + 4 * i)), 'the init table is the shipped .data');
});

/* --------------------------------- DGI-003: the mode-1 resume frame
 * unpauses WITHOUT accruing.
 * MiniGame_Render PLAY tail past the @0x6878c gate: getTimerPause @0x68790,
 * TimerPause(0) @0x687f0/@0x687f4, fallthrough b drawTimer(1) @0x687f8.
 * TimerPause(0) only stamps MC_knlCurrentTime @0x79b6c into start+0x18
 * (@0x430f4 bl / @0x430f8 strd) — remain is DERIVED by
 * getCurRemainTime @0x43058 as limit-(banked+now-start), so the resume
 * frame accrues ~0. Unreachable at the Digi sites (timer off) but live on
 * other timed minigame routes (e.g. scene 109 op28[3] -> slot 7). */
test('DGI-003: the mode-1 resume frame unpauses without accruing (wall-time stamp, ~0)', () => {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  const runOp = (op, operands) => s.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
  runOp(28, [3]); // 180000 ms chapter timer, running
  runOp(20, [7, 0]); // parse frame @0x3ec94 parks op20; next tickEvent @0x3fa6c latches TimerPause(1) @0x67cf0/0x67cf4
  assert.equal(s.wait, 'yield', 'parse frame parked on yield');
  assert.equal(s.game.timer2.paused, false);
  s.tick(0);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true, 'load pause latched');
  assert.equal(s.advanceGameClock(50, 1), null, 'resume frame: unpause + poll, accrue ~0');
  assert.equal(s.game.timer2.paused, false, 'RESUMED @0x687f0');
  assert.equal(s.game.timer2.elapsedMs, 0, 'TimerPause(0) stamps wall time; the derived remain is unchanged');
  assert.equal(s.game.playTimeMs, 50, 'playtime still runs on the resume frame (SP3: no minigame PlaytimePause caller)');
  assert.equal(s.advanceGameClock(50, 1), null, 'the next PLAY frame accrues');
  assert.equal(s.game.timer2.elapsedMs, 50);
});

test('DGI-003-NATIVE-WORDS: resume tail and stamp pinned to the shipped words', requiresNative, () => {
  const { word } = elf();
  assert.equal(word(0x687f0), 0xe3a00000, 'mov r0,#0 @0x687f0');
  assert.equal(word(0x687f4), 0xebff6a31, 'bl GameFrame_TimerPause @0x687f4');
  assert.equal(word(0x687f8), 0xeaffffe7, 'b drawTimer(1) tail @0x687f8 (no accrual between)');
  assert.equal(word(0x430f4), 0xeb00da9c, 'bl MC_knlCurrentTime @0x430f4');
  assert.equal(word(0x430f8), 0xe1c401f8, 'strd start+0x18 @0x430f8');
});
