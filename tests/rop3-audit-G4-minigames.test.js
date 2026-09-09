/** Audit pack-3 JOB P3-G4 proof file — the minigame surfaces:
 *    light-keyproc-table-misread      MiniGame_Light_KeyProc @0x7c9f4 table
 *    press-gauge-exact-100-verdict    MiniGame_Press_gagePlus @0x7b684
 *    ana-grid-axis-misread            MiniGame_Ana_Render @0x79e3c
 *    minigame-popup-card-stripped     MiniGame_DrawPopUp @0x7ada8 + t/T_MINI
 *    press-release-button-sprite-cell-model  MiniGame_Press_Release_draw @0x7b950
 *    digi-pad-art-never-blitted       MiniGame_Digi_Render @0x7c1dc
 *    calendar-render-simplified       MiniGame_Calendar_Render @0x791cc
 *  Every assertion names the native word it pins; REFUTED id
 *  registry-answer-persist-init-mismatch is deliberately NOT modelled here
 *  (native GameData_initDGameData @0x4d8b0 `bl #0x7a194` generates the key at
 *  new-game — the FF sentinel never reaches a consumer).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  createMiniGame, stepMiniGame, renderMiniGame, describeSlot,
  KEY, POPUP, dialCell,
} from '../src/game/rop3/minigames/index.js';
import { ANALOG_X, ANALOG_SELX, ANALOG_Y, MONTH_X, MONTH_Y, DAY, DIGIT_X, DIGIT_Y } from '../src/game/rop3/minigames/native.js';
import {
  describeRoP3MinigameDraw, validateRoP3MinigameArt, paintRoP3Minigame,
} from '../src/render/rop3/minigame.js';

const root = new URL('../', import.meta.url);
const tick = (frames = 1, nowMs = 0) => ({ type: 'tick', frames, nowMs });

function openGame(slot, ctx = {}) {
  let s = createMiniGame(slot, { nowMs: 0, ...ctx });
  if (s.popup === POPUP.INTRO) s = stepMiniGame(s, KEY.OK).state;
  return s;
}

/* ---------------- light-keyproc-table-misread ---------------- */

test('P3-G4 light keymap: RIGHT shifts forward, LEFT/4 shift BACK, DOWN is CONSUMED, 5 presses', () => {
  let s = openGame(2, { rng: (lo) => lo });
  // RIGHT: entry idx1 @0x7ca2c `b 0x7cb1c` — the SHIFT arm, not pressSelect.
  s = stepMiniGame(s, KEY.RIGHT).state;
  assert.equal(s.combo, 1, 'RIGHT → shiftCurSel3 add (@0x77324, cmn r2,#4 @0x772fc)');
  assert.equal(s.attempts, 5, 'RIGHT burns NO attempt (the old port popped the combo here)');
  // LEFT: entry idx2 @0x7ca30 `b 0x7cb1c` with key −3 → fall-through 0x77304 sub.
  s = stepMiniGame(s, KEY.LEFT).state;
  assert.equal(s.combo, 0, 'LEFT steps BACKWARD (0x77304 sub arm)');
  s = stepMiniGame(s, KEY.LEFT).state;
  assert.equal(s.combo, 5, 'backward wraps mod 6: 0 → 5 ((cursor+5+1)%6 via idivmod @0x9bbc4)');
  // '4' → 0x7cb0c `b 0x7cb1c` → beq 0x77304: sub.
  s = stepMiniGame(s, 0x34).state;
  assert.equal(s.combo, 4, "'4' steps backward (@0x772e8 `cmp r2,#0x34; beq 0x77304`)");
  // '6' → 0x7cb14 → 0x77324: add.
  s = stepMiniGame(s, 0x36).state;
  assert.equal(s.combo, 5, "'6' steps forward (@0x772f4 `cmp r2,#0x36; beq 0x77324`)");
  // DOWN: entry idx3 @0x7ca34 `b 0x7cb18` = `pop {r4, pc}` — consumed.
  const before = { combo: s.combo, attempts: s.attempts };
  s = stepMiniGame(s, KEY.DOWN).state;
  assert.equal(s.combo, before.combo, 'DOWN does NOT shift (0x7cb18 consume)');
  assert.equal(s.attempts, before.attempts, 'DOWN does not select either');
  // OK/'5' pressSelect @0x7cb30 → 0x7c960.
  s = stepMiniGame(s, 0x35).state;
  assert.equal(s.attempts, 4, "'5' → pressSelect (entry @0x7cb10 `b 0x7cb30`)");
  s = stepMiniGame(s, KEY.UP).state;
  assert.equal(s.attempts, 4, 'UP consumed (idx4 @0x7ca38 `b 0x7cb18`)');
});

test('P3-G4 light: walk to combo 5 with ONE backward step and solve variant 0 → bit-52 path live', () => {
  let s = openGame(2, { rng: (lo) => lo });
  s = stepMiniGame(s, KEY.LEFT).state;                          // 0 → 5 (native back-shift)
  assert.equal(s.combo, 5);
  // press combos 5,0,2,3? solve requires XOR of picked unit rows all-lit:
  // variant 0 rows {0,2,3} lit (pinned in rop3-minigames); walk with the
  // FIXED map: RIGHT 0→…; here use forwards/backwards only.
  for (let i = 0; i < 3; i += 1) s = stepMiniGame(s, KEY.RIGHT).state; // 5→0→1→2
  s = stepMiniGame(s, KEY.OK).state;                            // combo 2
  s = stepMiniGame(s, KEY.LEFT).state;                          // 2→1
  s = stepMiniGame(s, KEY.LEFT).state;                          // 1→0
  s = stepMiniGame(s, KEY.OK).state;                            // combo 0
  s = stepMiniGame(s, KEY.RIGHT).state;                         // 0→1
  s = stepMiniGame(s, KEY.RIGHT).state;                         // 1→2
  s = stepMiniGame(s, KEY.RIGHT).state;                         // 2→3
  s = stepMiniGame(s, KEY.OK).state;                            // combo 3 → all lit
  assert.equal(s.popup, POPUP.SUCCESS, 'combos {2,0,3} via forward+backward shifts solve variant 0');
});

/* ---------------- press-gauge-exact-100-verdict ---------------- */

test('P3-G4 gagePlus: exactly 100 stores and returns (bxle lr @0x7b6c0); the verdict fires on >100 only', () => {
  let s = openGame(6, { nowMs: 0 });                            // step 6 (slot 6)
  for (let i = 0; i < 15; i += 1) s = stepMiniGame(s, KEY.OK).state; // 90
  s = stepMiniGame(s, KEY.OK).state;                            // +6 → exactly 96+... (16th = 96)
  assert.equal(s.gauge, 96);
  s = stepMiniGame(s, { type: 'tick', frames: 9, nowMs: 1 }).state; // decay wrap −3 → 93
  assert.equal(s.gauge, 93, 'decay twin intact after the gate change');
  let p = openGame(6, { nowMs: 0 });
  for (let i = 0; i < 16; i += 1) p = stepMiniGame(p, KEY.OK).state;   // 96
  p = stepMiniGame(p, { type: 'tick', frames: 8, nowMs: 1 }).state;    // no decay wrap
  p = stepMiniGame(p, KEY.OK).state;                            // 96+6 = 102 → clamp + judge
  assert.equal(p.gauge, 100, 'sum > 100 stores the clamp (@0x7b6c4/0x7b6c8)');
  assert.equal(p.popup, POPUP.SUCCESS, 'the >100 tail b 0x7b2f4 judges (@0x7b6cc)');
});

test('P3-G4 release hold: the +3/frame gain runs through gagePlus (Release_Render @0x7c17c `bl 0x7b684`), judged only on a >100 sum', () => {
  let s = openGame(8, { nowMs: 0 });
  s = stepMiniGame(s, KEY.OK).state;                            // hold stamp (@0x7da20 arm)
  // Held frames 37: +3·37 minus four decay wraps (f 9/18/27/36) = 99 — no
  // verdict anywhere near the clamp; the 38th frame sums 102 → clamp+judge.
  for (let f = 1; f <= 37; f += 1) s = stepMiniGame(s, tick(1, f * 50)).state;
  assert.equal(s.gauge, 99, `gauge ${s.gauge} after 37 held frames`);
  assert.equal(s.popup, POPUP.PLAY, 'no result while the sum stays ≤ 100');
  s = stepMiniGame(s, tick(1, 1900)).state;                     // 99+3 = 102 → clamp + judge
  assert.equal(s.gauge, 100);
  assert.equal(s.popup, POPUP.SUCCESS, 'the >100 held frame judges through the shared CheckSucFail tail');
});

/* ---------------- press-release-button-sprite-cell-model ---------------- */

// move-back-means (2026-10-01 native-parity pass): the render assertions below
// once pinned the pre-parity op vocabulary and several non-native readings
// (Y ladder including the 0 pad, cursor on _iAnalog_X, the keypad text bank,
// a single month slice, a 0xb9 card fill). They now pin the native LEAF ops
// of guest3.arm32, Unicorn-proven frame-by-frame in rop3-parity-minigames.
const OX = 120; const OY = 200; const DPY = 45;
const frame = (s, nowMs = (s.nowMs | 0) + 50) => stepMiniGame(s, tick(1, nowMs)).state;

test('P3-G4 button sprite: cell cycles with [st+0x44], action by slot (sub #6 / cmp #1 @0x7b988)', () => {
  const press = renderMiniGame(frame(openGame(6, { nowMs: 0 }))).find((o) => o.k === 'sprite');
  assert.ok(press, 'press renders the button sprite');
  assert.equal(press.a, 0, 'slot 6 → action 0 (movls @0x7b994)');
  assert.equal(press.frame, 0, '[st+0x44] init 0 (@0x7e1ec)');
  const release = renderMiniGame(frame(openGame(8, { nowMs: 0 }))).find((o) => o.k === 'sprite');
  assert.equal(release.a, 1, 'slot 8 → action 1 (movhi @0x7b998) — release slots get the OTHER skin');
  let s = openGame(9, { nowMs: 0 });
  s = stepMiniGame(s, tick(6, 6)).state;                        // six drawn frames; the 6th draws cell 5
  const op = renderMiniGame(s).find((o) => o.k === 'sprite');
  assert.equal(op.frame, 5, 'cell = the per-frame cycled [st+0x44] (add r0,#1 / strb r0 @0x7b9b4-0x7b9bc)');
  assert.equal(op.a, 1, 'slot 9 → action 1');
  assert.deepEqual([op.x, op.y, op.flags], [OX, OY - 0x19, 0x12]);
});

test('P3-G4 dial grid: 2 columns × 5 rows, x=X[i/5], y=DPY+Y[i%5] with Y = _iAnalog_Y @0xa8150 (49..); cursor on _iAnalog_SelX', () => {
  let s = createMiniGame(13, {});
  s = { ...s, cells: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], count: 4, popupV: -1, popup: 'play' };
  const cells = renderMiniGame(frame(s)).filter((o) => o.k === 'eff' && o.c === 0);
  assert.equal(cells.length, 10);
  assert.equal(new Set(cells.map((o) => `${o.x},${o.y}`)).size, 10, 'all ten dial positions distinct');
  assert.deepEqual([...new Set(cells.map((o) => o.x))].sort((a, b) => a - b), [OX + ANALOG_X[0], OX + ANALOG_X[1]]);
  assert.deepEqual([...new Set(cells.map((o) => o.y))].sort((a, b) => a - b), [49, 79, 109, 139, 168].map((y) => y + DPY), 'GOT+0xc80 → 0xa8150: the ladder starts at 49 (no 0 pad)');
  assert.deepEqual([cells[6].x, cells[6].y], [OX + ANALOG_X[1], DPY + ANALOG_Y[1]]);
  const cur = renderMiniGame(frame({ ...s, cursor: 7 })).find((o) => o.k === 'eff' && o.c === 1);
  assert.deepEqual([cur.x, cur.y, cur.mir], [OX + ANALOG_SELX[1], DPY + ANALOG_Y[2] + 4, 8], 'cursor = SelX[c/5], DPY+Y[c%5]+4, mirrored (8) on the right column (0x7a05c)');
});

test('P3-G4 dial SUBMIT: armed draws the gbm child-1 frame at SelX[2], DPY+Y[5]+4', () => {
  const armed = renderMiniGame(frame({ ...createMiniGame(0, { answer: [1, 2, 4, 5] }), armed: 1, popupV: -1, popup: 'play' }));
  const submit = armed.find((o) => o.k === 'eff' && o.c === 1);
  assert.equal(submit.src, 'i/MGR_MINI_00');
  assert.deepEqual([submit.x, submit.y], [OX + ANALOG_SELX[2], DPY + ANALOG_Y[5] + 4]);
});

test('P3-G4 popup cards: the intro/result card reads t/T_TOUCH_MINI (bank 0xb) with native DrawPopUp geometry', () => {
  const linked = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets3/linked-text.json', root)), 'utf8'));
  assert.equal(linked.banks['t/T_MINI'].entries.length, 70);
  assert.equal(linked.banks['t/T_TOUCH_MINI'].entries.length, 70);
  const touch = linked.banks['t/T_TOUCH_MINI'].entries.map((e) => e.text);
  const texts = (bank, i) => (bank === 0xb ? touch[i] : '');
  const intro = createMiniGame(0, { answer: [1, 2, 4, 5], texts });
  const ops = renderMiniGame(frame(intro));
  const t = ops.filter((o) => o.k === 'textOutline' || o.k === 'text');
  assert.deepEqual(t.map((o) => o.text), [[0xb, 0], [0xb, 1], [0xb, 2]]);
  assert.deepEqual(t.map((o) => [o.x, o.y]), [[OX, OY - 0x5a + 0x16], [OX, OY - 0x5a + 0x2c], [OX, OY - 0x5a + 0x2c + 10 + 2 * 16]]);
  assert.ok(ops.some((o) => o.k === 'fillA' && o.x === 13 && o.y === 117 && o.w === 0xd8 && o.h === 144 && o.alphaPct === 0x5a && o.rgb === 0x736d64), 'card body DM_FillRectAlphaRGB(13,117,216,2·72, 90 %) @0x7a8f4');
  const fail = frame(stepMiniGame({ ...stepMiniGame(intro, KEY.OK).state, popupV: 2, popup: POPUP.FAILURE }, tick(1, 1)).state);
  const rt = renderMiniGame(fail).filter((o) => o.k === 'textOutline');
  assert.deepEqual(rt.map((o) => o.text), [[0xb, 0], [0xb, 4]], 'result FAIL line = base+4');
  assert.equal(rt[0].y, OY - 0x2d + 0x16, 'result title at oy−0x2d+0x16');
});

test('P3-G4 host wiring: app.js reads both text banks and drives the native frame seam', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('src/app.js', root)), 'utf8');
  assert.ok(/rop3MiniTexts = parseRoP3MiniTexts\(await fetchJson\('linked-text.json'\)\)/.test(src), 'the mount reads /assets3/linked-text.json');
  assert.ok(/'t\/T_TOUCH_MINI'/.test(src), 'the touch bank (DrawPopUp bank 0xb) is parsed');
  assert.ok(/rop3MiniFrame\(rop3Mini\.state, input\.nowMs, rop3MiniTextFn\)/.test(src), 'one MiniGame_Render frame per pump tick');
  assert.ok(/rop3MiniKeyPressed\(/.test(src) && /rop3MiniKeyReleased\(/.test(src), 'KeyPressed/KeyReleased seam');
});

test('P3-G4 digital lock: lamps (FillRectRGB 19×19) then the imb, then the i/MGR_MINI_04 faces/strip per phase', () => {
  let s = createMiniGame(4, { rng: ((v) => () => { v[0] = (v[0] + 5) % 12; return v[0]; })([0]), backImgIdx: 4 });
  s = stepMiniGame(s, KEY.OK).state;                            // intro close arms round 0
  s = frame(s);
  const p0 = renderMiniGame(s);
  assert.equal(p0.filter((o) => o.k === 'fill' && o.w === 0x13 && o.rgb === 0xfff5b0).length, 12, 'phase 0 lamps on (@0x7c550)');
  assert.equal(p0.filter((o) => o.k === 'eff' && o.src === 'i/MGR_MINI_04' && o.c === 0).length, 12, 'phase 0 faces (@0x7c36c)');
  while (s.phase !== 2) s = frame(s);
  const p2 = renderMiniGame(frame(s));
  assert.equal(p2.filter((o) => o.k === 'fill' && o.w === 0x13).length, 1, 'phase 2: the playback lamp only (@0x7c260)');
  assert.equal(p2.filter((o) => o.k === 'eff' && o.src === 'i/MGR_MINI_04').length, 1, 'phase 2: the current digit face only (@0x7c7fc)');
  while (s.phase !== 3) s = frame(s);
  const strip = renderMiniGame(frame(s)).find((o) => o.k === 'eff' && o.src === 'i/MGR_MINI_04' && o.c === 1);
  assert.deepEqual([strip.x, strip.y, strip.blend], [OX + DIGIT_X[3], OY + DIGIT_Y[4], 2], 'phase 3 strip at Digit_X[3], Digit_Y[4] (−91), blend 2');
});

test('P3-G4 calendar: byte0 ≠ 0 draws BOTH month slices; day cell at the 0xa8162.. tables', () => {
  const mk = (answer) => renderMiniGame(frame(createMiniGame(1, { answer })));
  const a = mk([0, 5, 1, 9]);
  const clips = a.filter((o) => o.k === 'effClip');
  assert.equal(clips.length, 1, 'byte0 == 0: one slice (b1)');
  assert.deepEqual([clips[0].x, clips[0].y, clips[0].w, clips[0].cx], [OX + MONTH_X[1], OY + MONTH_Y, 12, 12 * 5]);
  const cellA = a.find((o) => o.k === 'eff' && o.c === 0);
  assert.deepEqual([cellA.x, cellA.y, cellA.blend], [OX + DAY.firstX + 23 * 4, OY + DAY.firstY + 24 * 2, 3]);
  const b = mk([1, 2, 2, 3]).filter((o) => o.k === 'effClip');
  assert.deepEqual(b.map((o) => [o.x, o.cx]), [[OX + MONTH_X[0], 12], [OX + MONTH_X[1], 24]], 'byte0 ≠ 0: tens slice at X[0] then ones at X[1] (0x79448 → 0x79274)');
  const z = mk([0, 0, 0, 0]).find((o) => o.k === 'eff' && o.c === 0);
  assert.equal(z.x, OX + DAY.firstX - 23, 'day 0 → col −1 (truncated division)');
  assert.ok(mk([0, 5, 1, 9]).some((o) => o.k === 'img' && o.src === 'i/MGR_GUI' && o.c === 0x1c && o.anchor === 0x24), 'the touch-build back button (GUI child 0x1c at W,H anchor 0x24)');
});

test('P3-G4 dialCell answer semantics untouched by the grid fix ((d+9)%10 @0x7b3c0)', () => {
  assert.deepEqual([2, 4, 6, 9].map(dialCell), [1, 3, 5, 8]);
});
