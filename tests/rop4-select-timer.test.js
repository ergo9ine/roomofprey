/** RoP4 select countdown and its expiry: EventMgr::DrawSTimer @0x85a3c (the clock model src/render/rop4/select-timer.js) inside
 *  the choice box (src/game/rop4/select4.js on the event frame), checked against the shipped game run under unicorn.
 *
 *  Expected values: libroomofprey4.arm32 booted to the first room's free roam (tools/rop-audit/rop4_game_oracle.py),
 *  EventMgr::onFunction(op, token) with a hand-fed operand token (the harness of tools/rop-audit/rop4-select-cpu.py), frames stepped
 *  with GameImpl::update + SDKCanvas::paint at 33 ms, pointer events between frames; per frame the df2120 DrawImageClip cells, the
 *  EvtPopup / STimer cells and the calls of SetSelectOkKey / SetSelectSwitch / STimerPause / CloseEvtPopup (P4-B-S07 design, §1.4):
 *   U1 op107 [10, 1, 3, 4, 5, 8] untouched: state 1 from f8, cursor -1, paused, run time 0 through f419 (13.8 s); no answer; every
 *      state-1 frame draws 00:10.00 at x 152 161 170 177 186 195 202 211, y 19.
 *   U2 op105 [10, 4, 5, 8] untouched (quarrel page): state 1 from f5, the same, and no cell ever.
 *   U3 op107, bar 1 at f14 / f15 (187, 99): the clock starts in f15; 00:09.96 at f16 ... 00:00.00 at f318; in f319 SetSelectOkKey
 *      answers bar 1 (switch 33, KeyPressedInTextBox); CloseEvtPopup at f331.
 *   U4 op105, bar 0 at f14 / f15 (177, 188): no cell ever; switch 32 in f319; CloseEvtPopup at f331.
 *   U5 op107, bar 1 at f14 / f15, (5, 5) at f20 / f21 (nothing), bar 0 at f26 / f27 (SE 0x66a, no STimerPause): switch 32 in f319
 *      (the f15 clock), state 3 at f328, CloseEvtPopup at f331.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SEL_TIMER_STRIP, STIMER_COLON, STIMER_DOT, stimerRead4, stimerFields4, stimerShown4, stimerExpired4, stimerCells4,
} from '../src/render/rop4/select-timer.js';
import { createFrameHost, BaseFrame } from '../src/ui/rop4/framehost.js';
import { EventMgrUi } from '../src/ui/rop4/eventmgr.js';
import { nodeAssets } from './helpers/rop4-ui-assets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const word = (a) => BIN.readUInt32LE(a) >>> 0;
const hex = (n) => `0x${n.toString(16)}`;
function branchTarget(at) {
  const w = word(at);
  assert.ok([0x0a, 0x0b].includes((w >>> 24) & 0xf), `@${hex(at)} is not a B / BL`);
  let imm = (w & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

test('native words: the clock is armed paused, started by the first highlight, drawn and expired only by DrawSTimer', () => {
  const pins = [
    [0x8049c, 0xe3a01000, 'STimerOn: mov r1,#0 (STimerPause(0) inside)'],
    [0x875cc, 0xe3a01001, 'SetSelect 104 / 105: mov r1,#1'],
    [0x875e0, 0xe584373c, 'SetSelect 104 / 105: str r3(0),[r4,#0x73c]'],
    [0x876f8, 0xe3a01001, 'SetSelect 106 / 107: mov r1,#1'],
    [0x87704, 0xe584a73c, 'SetSelect 106 / 107: str sl(0),[r4,#0x73c]'],
    [0x85f90, 0xe1d031f8, 'DrawSelect: ldrsh r3,[r0,#0x18] (seconds)'],
    [0x85f98, 0xda000009, 'DrawSelect: ble (untimed: no DrawSTimer)'],
    [0x85fa4, 0xe3700801, 'DrawSelect: cmn r0,#0x10000 (cursor -1?)'],
    [0x85fa8, 0x0a000002, 'DrawSelect: beq (cursor -1: the clock is left as it is)'],
    [0x85fac, 0xe5d53740, 'DrawSelect: ldrb r3,[r5,#0x740] (paused?)'],
    [0x85fb4, 0x1a000050, 'DrawSelect: bne @0x860fc (paused: start it)'],
    [0x86100, 0xe3a01000, 'DrawSelect: mov r1,#0'],
    [0x85a54, 0xe5d43740, 'DrawSTimer: ldrb r3,[r4,#0x740] (paused: elapsed = run time)'],
    [0x85a78, 0xe1560003, 'DrawSTimer: cmp r6,r3 (elapsed vs limit)'],
    [0x85a84, 0x21a07009, 'DrawSTimer: movhs r7,sb (run out: the fields read 0)'],
    [0x85b04, 0xe2411001, 'DrawSTimer: sub r1,r1,#1 (state - 1)'],
    [0x85b08, 0xe3510001, 'DrawSTimer: cmp r1,#1'],
    [0x85b0c, 0x9a000017, 'DrawSTimer: bls @0x85b70 (state 1 / 2: draw)'],
    [0x85b70, 0xe5d41741, 'DrawSTimer: ldrb r1,[r4,#0x741] (variant)'],
    [0x85b78, 0x0affffe4, 'DrawSTimer: beq @0x85b10 (no variant: no cells)'],
    [0x85b90, 0xe242201c, 'DrawSTimer: sub r2,r2,#0x1c (anchor x)'],
    [0x85b94, 0xe08220c0, 'DrawSTimer: add r2,r2,r0,asr #1 (+ d6 >> 1)'],
    [0x85b98, 0xe28aa013, 'DrawSTimer: add sl,sl,#0x13 (anchor y)'],
    [0x85cd0, 0xe3a0c00a, "DrawSTimer: mov ip,#0xa (the ':' column)"],
    [0x85df0, 0xe3a0c00b, "DrawSTimer: mov ip,#0xb (the '.' column)"],
    [0x85d2c, 0xe2877007, 'DrawSTimer: add r7,r7,#7 (after the colon)'],
    [0x85e58, 0xe2877007, 'DrawSTimer: add r7,r7,#7 (after the dot)'],
    [0x85b10, 0xe1560003, 'DrawSTimer: cmp r6,r3 (run out?)'],
    [0x85b14, 0x3a000004, 'DrawSTimer: blo (not yet)'],
    [0x85b24, 0xe3530001, 'DrawSTimer: cmp r3,#1 (EvtPopup state 1)'],
    [0x85b28, 0x0a0000f7, 'DrawSTimer: beq @0x85f0c (answer)'],
    [0x865ec, 0xe3700801, 'onReleasedComponent: cmn r0,#0x10000 (cursor still -1 after SetCurSel?)'],
    [0x865f0, 0x0a00004f, 'onReleasedComponent: beq @0x86734 (only then a paused clock resumes)'],
    [0x86744, 0xe3a01000, 'onReleasedComponent: mov r1,#0'],
    [0xab6fc, 0xe1d030f2, 'Menu::SetCurSel: ldrsh r3,[r0,#2] (max)'],
    [0xab700, 0xe1530001, 'Menu::SetCurSel: cmp r3,r1'],
    [0xab704, 0xd3a00000, 'Menu::SetCurSel: movle r0,#0 (refused only when max <= v)'],
    [0xab70c, 0xe1c010b0, 'Menu::SetCurSel: strh r1,[r0] (the cursor)'],
    [0x8044c, 0xe3a01001, 'GotoCharacterMenu: mov r1,#1 (the info button pauses the clock)'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a), w, `${why} @${hex(a)}`);
  const calls = [
    [0x804b0, 0x803d4, 'STimerOn -> STimerPause'],
    [0x875c8, 0x80488, 'SetSelect 104 / 105 -> STimerOn'],
    [0x875d4, 0x803d4, 'SetSelect 104 / 105 -> STimerPause(1)'],
    [0x876f0, 0x80488, 'SetSelect 106 / 107 -> STimerOn'],
    [0x876fc, 0x803d4, 'SetSelect 106 / 107 -> STimerPause(1)'],
    [0x85f9c, 0xab740, 'DrawSelect -> Menu::GetCurSel'],
    [0x86104, 0x803d4, 'DrawSelect -> STimerPause(0)'],
    [0x85fc0, 0x85a3c, 'DrawSelect -> DrawSTimer (its only caller)'],
    [0x85f10, 0x85990, 'DrawSTimer -> SetSelectOkKey (the expiry answer)'],
    [0x865dc, 0xab6fc, 'onReleasedComponent -> Menu::SetCurSel'],
    [0x86748, 0x803d4, 'onReleasedComponent -> STimerPause(0)'],
    [0x80450, 0x803d4, 'GotoCharacterMenu -> STimerPause(1)'],
    ...[0x85c64, 0x85ccc, 0x85d18, 0x85d88, 0x85dec, 0x85e3c, 0x85ea0, 0x85f00].map((a, i) => [a, 0x9adb4, `DrawSTimer cell ${i} -> DrawImageClip`]),
  ];
  for (const [a, to, why] of calls) assert.equal(branchTarget(a), to, `${why} @${hex(a)}`);
});

test('the clock model against the unicorn readouts: frozen while paused, MM:SS.CC while running, the gates', () => {
  const VIEW = { s2: 0, s4: 0, s6: 360 }; // Scene::InitVar of the oracle's room: S+6 = W - 40 = 360
  const paused = stimerRead4({ limit: 10000, base: 1234, acc: 0, paused: 1 }, 999999);
  assert.deepEqual(paused, { elapsed: 0, remain: 10000 }, 'paused: the full limit, whatever the clock says');
  assert.deepEqual(stimerCells4(stimerFields4(paused, 10000), VIEW).map((c) => [c.col, c.x, c.y]),
    [[0, 152, 19], [0, 161, 19], [STIMER_COLON, 170, 19], [1, 177, 19], [0, 186, 19], [STIMER_DOT, 195, 19], [0, 202, 19], [0, 211, 19]],
    'U1: 00:10.00 at the anchor (360 >> 1) - 0x1c = 152, y 0x13, +0 +9 +18 +25 +34 +43 +50 +59');
  const cols = (run) => stimerCells4(stimerFields4(stimerRead4({ limit: 10000, base: 5000, acc: 0, paused: 0 }, 5000 + run), 10000), VIEW).map((c) => c.col);
  const frames = [ // U3: ms since the highlight frame f15 -> the native cells of f16, f46, f47, f100, f200, f300, f316, f317, f318, f319
    [33, [0, 0, 10, 0, 9, 11, 9, 6]], [1023, [0, 0, 10, 0, 8, 11, 9, 7]], [1056, [0, 0, 10, 0, 8, 11, 9, 4]],
    [2805, [0, 0, 10, 0, 7, 11, 1, 9]], [6105, [0, 0, 10, 0, 3, 11, 8, 9]], [9405, [0, 0, 10, 0, 0, 11, 5, 9]],
    [9933, [0, 0, 10, 0, 0, 11, 0, 6]], [9966, [0, 0, 10, 0, 0, 11, 0, 3]], [9999, [0, 0, 10, 0, 0, 11, 0, 0]],
    [10032, [0, 0, 10, 0, 0, 11, 0, 0]],
  ];
  for (const [run, want] of frames) assert.deepEqual(cols(run), want, `${run} ms after the highlight`);
  assert.equal(stimerCells4({ mm: 0, ss: 0, cs: 0 }, { s2: 0, s4: 0, s6: 280 })[0].x, 112, 'the anchor follows the live view width (S+6)');
  assert.deepEqual([SEL_TIMER_STRIP.w / SEL_TIMER_STRIP.cols, SEL_TIMER_STRIP.h], [9, 14], 'df2120: 12 cells of 9 x 14');
  assert.deepEqual([0, 1, 2, 3].map((st) => stimerShown4(st, 1)), [false, true, true, false], 'drawn in state 1 / 2 only');
  assert.equal(stimerShown4(1, 0), false, 'no variant byte (104 / 105): never drawn');
  const run = (ms) => stimerRead4({ limit: 10000, base: 0, acc: 0, paused: 0 }, ms);
  assert.equal(stimerExpired4(run(9999), 10000, 1), false, 'f318: not yet');
  assert.equal(stimerExpired4(run(10032), 10000, 1), true, 'f319: answered');
  assert.equal(stimerExpired4(run(10032), 10000, 2), false, 'already answered (state 2)');
  assert.equal(stimerExpired4(stimerRead4({ limit: 10000, base: 0, acc: 0, paused: 1 }, 1e9), 10000, 1), false, 'paused: never');
});

// ---- the box on the frame host (the GameFrame state-2 stand-in of tests/rop4-parity-select.test.js)
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8'));
const STRINGS = new Map(SCEN.scenes.find((sc) => sc.id === 163).strings.entries.map((e) => {
  const b = Uint8Array.from(Buffer.from(e.hex, 'hex'));
  const z = b.indexOf(0);
  return [e.id, z < 0 ? b : b.subarray(0, z)];
}));
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };

class BoxFrame extends BaseFrame {
  constructor(host, id) {
    super(host, id);
    this.log = [];
    this.em = new EventMgrUi({
      frame: this, view: VIEW, now: () => host.now(), getString: (sid) => STRINGS.get(sid),
      sinks: {
        se: (sid) => this.log.push(['se', sid]),
        switchWrite: (idx, val) => this.log.push(['switch', idx, val]),
        questionKey: () => this.log.push(['qkey']),
        closed: () => this.log.push(['close']),
      },
    });
  }

  onReleasedComponent(i, j) { this.em.onReleasedComponent(i, j); }
  uiOnSpriteEndFrame(i, a) { this.em.uiOnSpriteEndFrame(i, a); }
  keyReleased(code) { if (!this.em.keyReleased(code)) super.keyReleased(code); }
  preRender(g) { this.em.preRender(g); }
  postRender(g) { this.em.postRender(g); this.em.drawDefSingle(g); }
}

/** Open op with its operand bytes, inject [frame, kind, x, y] pointer events before each frame, step `frames` frames (33 ms each). */
function play(op, bytes, events, frames) {
  const assets = nodeAssets();
  const host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, factories: { 2: (h, id) => new BoxFrame(h, id) } });
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  const frame = host.frame;
  const S = frame.em.openSelect(op, bytes);
  frame.log.length = 0;
  const out = [];
  for (let f = 0; f < frames; f += 1) {
    for (const [at, kind, x, y] of events) if (at === f) host.pointer(kind, x, y);
    const ops = host.step();
    out.push({
      f, state: S.state, cur: S.cur, paused: S.paused, acc: S.acc >>> 0,
      cells: ops.filter((o) => o.op === 'region' && o.rec === 'df2120_0').map((o) => [o.sx / 9, o.x, o.y]),
      log: frame.log.splice(0),
    });
    if (S.state === -1) break;
  }
  return out;
}
const OP107 = [0x6b, [10, 1, 3, 4, 5, 8]];
const OP105 = [0x69, [10, 4, 5, 8]];
const FROZEN = [[0, 152, 19], [0, 161, 19], [10, 170, 19], [1, 177, 19], [0, 186, 19], [11, 195, 19], [0, 202, 19], [0, 211, 19]];
const switches = (run) => run.flatMap((r) => r.log.filter((l) => l[0] === 'switch').map((l) => [r.f, l[1]]));
const firstAt = (run, tag) => run.find((r) => r.log.some((l) => l[0] === tag))?.f ?? null;

test('U1: an untouched op107 box never runs out: 00:10.00 frozen, cursor -1, paused, no answer through f419', () => {
  const run = play(...OP107, [], 420);
  assert.equal(run.length, 420);
  assert.equal(run.findIndex((r) => r.state === 1), 8, 'state 1 (waiting) from f8');
  assert.ok(run.slice(0, 8).every((r) => r.cells.length === 0), 'no cells while the box opens (state 0)');
  for (const r of run.slice(8)) assert.deepEqual(r.cells, FROZEN, `f${r.f}: 00:10.00, frozen`);
  assert.deepEqual(switches(run), [], 'no SetSelectOkKey, no switch');
  assert.deepEqual([run[419].state, run[419].cur, run[419].paused, run[419].acc], [1, -1, 1, 0]);
});

test('U2: an untouched op105 box (quarrel page) never runs out and never draws its clock', () => {
  const run = play(...OP105, [], 420);
  assert.equal(run.findIndex((r) => r.state === 1), 5, 'state 1 from f5');
  assert.ok(run.every((r) => r.cells.length === 0), 'variant 0: no cell (@0x85b70-@0x85b78)');
  assert.deepEqual(switches(run), []);
  assert.deepEqual([run[419].state, run[419].cur, run[419].paused, run[419].acc], [1, -1, 1, 0]);
});

test('U3: the first highlight starts the clock; at the limit DrawSTimer answers the highlighted bar', () => {
  const run = play(...OP107, [[14, 'press', 187, 99], [15, 'release', 187, 99]], 420);
  assert.deepEqual(run[15].log, [['se', 0x66a]], 'f15: the release highlights bar 1 (SE 0x66a)');
  assert.deepEqual([run[15].cur, run[15].paused], [1, 0], 'f15: DrawSelect started the clock (STimerPause(0) @0x86104)');
  const at = (f) => run[f].cells.map((c) => c[0]);
  assert.deepEqual(at(15), [0, 0, 10, 1, 0, 11, 0, 0]);
  assert.deepEqual(at(16), [0, 0, 10, 0, 9, 11, 9, 6]);
  assert.deepEqual(at(46), [0, 0, 10, 0, 8, 11, 9, 7]);
  assert.deepEqual(at(100), [0, 0, 10, 0, 7, 11, 1, 9]);
  assert.deepEqual(at(318), [0, 0, 10, 0, 0, 11, 0, 0]);
  assert.deepEqual(switches(run), [[319, 33]], 'f319: switch (8 << 2) + 1');
  assert.deepEqual(run[319].log, [['switch', 33, 1], ['qkey']], 'SetSelectOkKey, then KeyPressedInTextBox (op107)');
  assert.equal(run[319].state, 2);
  assert.equal(firstAt(run, 'close'), 331, 'CloseEvtPopup at f331');
});

test('U5: moving the highlight keeps the running clock; the bar highlighted at the limit is answered', () => {
  const run = play(...OP107, [[14, 'press', 187, 99], [15, 'release', 187, 99], [20, 'press', 5, 5], [21, 'release', 5, 5],
    [26, 'press', 184, 67], [27, 'release', 184, 67]], 420);
  assert.deepEqual([run[21].cur, run[21].log], [1, []], 'a release outside the bars changes nothing');
  assert.deepEqual([run[27].cur, run[27].paused, run[27].log], [0, 0, [['se', 0x66a]]], 'f27: bar 0 highlighted, the clock runs on');
  assert.ok(run.slice(15).every((r) => r.cur !== -1), 'the cursor never returns to -1');
  assert.deepEqual(switches(run), [[319, 32]], 'f319 (the f15 clock): switch (8 << 2) + 0');
  assert.equal(run.findIndex((r) => r.state === 3), 328, 'closing from f328');
  assert.equal(firstAt(run, 'close'), 331);
});

test('U4: op105 runs the same clock invisibly and answers the highlighted bar at the limit', () => {
  const run = play(...OP105, [[14, 'press', 177, 188], [15, 'release', 177, 188]], 420);
  assert.deepEqual([run[15].cur, run[15].paused], [0, 0], 'f15: bar 0 highlighted, the clock started');
  assert.ok(run.every((r) => r.cells.length === 0), 'no cell ever');
  assert.deepEqual(switches(run), [[319, 32]], 'f319: switch (8 << 2) + 0');
  assert.equal(firstAt(run, 'close'), 331);
});
