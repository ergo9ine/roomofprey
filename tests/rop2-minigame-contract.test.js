/** RoP2 minigame CONTRACT pin — `src/game/rop2/minigames/contract.js` is the
 *  frozen surface rop2-vm-core and rop2-host-integration code against. Every
 *  value pinned here is cited to a native address in libroomofprey2.arm32
 *  (spec-port: .analysis/rop2/spec-port/minigame.md). If a name or number
 *  changes, this test must change WITH the spec, never with an implementation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KEY, NOKEY, POPUP, POPUP_VALUE, isGateKey, SFX_RESULT,
  STEP_RESULT_FIELDS, OUTCOME, SUC_SWITCH, FAIL_SWITCH, exitSwitch,
  INPUT_EVENT_TYPES, normalizeInput,
  FAMILY_METHODS, STATE_FIELDS, FAMILY_ARRAY_FIELDS, cloneState,
  CREATE_CTX_FIELDS, ANSWER_FIELDS,
  TIMER_DURATION_MS, TIMED_SLOTS,
  MINIGAME_SCREEN, RENDER_ORDER, WASH_ALPHA_PCT, DRAW_FLAG_0x12,
  SLOT_BG_INDEX, STATE_CALLOC, bgRecord, imbRecord, roomBackRecord,
  SLOT_ART, ART_CHILD_SIZES,
  MINIGAME_ORIGIN, IMB_FRAME_SIZE, BACKDROP_ANCHOR, centerAnchorTopLeft,
  DRAW_OPS, TOUCH_POPUP_KEY, pointInZone,
  validateCreateCtx, Rop2AnswerRequiredError, Rop2RngRequiredError,
} from '../src/game/rop2/minigames/contract.js';
import { rop2AlphaPct, rop2AlphaByte, rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';

test('KEY — virtual key model (KeyProc @0x67f98, EventMgr _iKeyCode @0xa16b0)', () => {
  assert.deepEqual({ ...KEY }, {
    UP: -1, DOWN: -2, LEFT: -3, RIGHT: -4, OK: -5, CLR: -16,
    STAR: 0x2a, HASH: 0x23,
    D0: 0x30, D1: 0x31, D2: 0x32, D3: 0x33, D4: 0x34, D5: 0x35, D6: 0x36, D7: 0x37, D8: 0x38, D9: 0x39,
  });
  assert.equal(NOKEY, 0xFFFFD8F1 | 0); // @0x67fa4 mvn #0x2700 / sub #0xe
});

test('popup gate accepts ONLY −5 / 0x35 / −16 (0x68098+0x68118 / 0x680e8+0x68124)', () => {
  for (const k of [-5, 0x35, -16]) assert.equal(isGateKey(k), true, `gate key ${k}`);
  // the README's 'any key' / '2'-alias claims and every other key are consumed:
  for (const k of [-1, -2, -3, -4, 0x32, 0x38, 0x34, 0x36, 0x30, 0x39, 0x2a, 0x23, 0x0d, 0]) {
    assert.equal(isGateKey(k), false, `non-gate ${k}`);
  }
});

test('POPUP ↔ native ctx[+4] bytes (SetPop @0x65bbc; 0x68098 branches)', () => {
  assert.deepEqual({ ...POPUP_VALUE }, { play: -1, intro: 0, success: 1, failure: 2 });
  assert.equal(SFX_RESULT, 'snd/S_EFF_00'); // SetPop(1|2) → SM_PlayEff(0,0) @0x65c28/0x7156c
});

test('SUC/FAIL switch tables + exit semantics (0x8642c / 0x86438 / ExitMiniGame @0x67ee8)', () => {
  assert.deepEqual([...SUC_SWITCH], [51, 52, 53, 54, 55, 57, 58, 60, 61, 63]);
  assert.deepEqual([...FAIL_SWITCH], [0xFF, 0xFF, 0xFF, 0xFF, 56, 0xFF, 59, 0xFF, 62, 64]);
  // r0≠0 → SUC unconditionally
  for (let slot = 0; slot < 10; slot += 1) {
    assert.deepEqual(exitSwitch(slot, true), { bit: SUC_SWITCH[slot], set: true });
  }
  // r0==0 → FAIL unless 0xFF (skipped at 0x67f0c cmn r0,#1 / beq 0x67f24)
  assert.deepEqual(exitSwitch(4, false), { bit: 56, set: true });
  assert.deepEqual(exitSwitch(7, false), { bit: null, set: false }); // puzzle CLR is FAILURE with 0xFF — 'return' does not exist
  assert.deepEqual(exitSwitch(1, false), { bit: null, set: false });
  assert.throws(() => exitSwitch(10, true), RangeError);
  assert.deepEqual([...OUTCOME], ['success', 'failure']); // no 'return', no 'timeout'
});

test('step()/input shapes frozen (STEP_RESULT_FIELDS, normalizeInput)', () => {
  assert.deepEqual([...STEP_RESULT_FIELDS], ['state', 'done', 'success']);
  assert.deepEqual([...INPUT_EVENT_TYPES], ['key', 'tick']);
  assert.deepEqual(normalizeInput(-5), { type: 'key', key: -5 });
  assert.deepEqual(normalizeInput({ type: 'key', key: 0x31 }), { type: 'key', key: 0x31 });
  assert.deepEqual(normalizeInput({ nowMs: 16 }), { type: 'tick', nowMs: 16, frames: 1 });
  assert.deepEqual(normalizeInput({ type: 'tick', nowMs: 16, frames: 3 }), { type: 'tick', nowMs: 16, frames: 3 });
  assert.equal(normalizeInput(undefined), null); // NOKEY — consumed, no effect
  assert.equal(normalizeInput({}), null);
});

test('family interface + state envelope fields', () => {
  assert.deepEqual([...FAMILY_METHODS], ['create', 'stepPlay', 'render', 'dispose']);
  assert.deepEqual([...STATE_FIELDS], ['slot', 'family', 'popup', 'done', 'success', 'timer', 'sfx', 'exit', 'nowMs']);
  assert.deepEqual(Object.keys(CREATE_CTX_FIELDS).sort(), ['answer', 'nowMs', 'rng', 'slot', 'tiles']);
  const st = { family: 'Ana', digits: [1, 2, 3, 4], answer: [1, 2, 3, 4], popup: 'play' };
  const c = cloneState(st);
  c.digits[0] = 9;
  assert.equal(st.digits[0], 1); // clone is real
  // Timing keeps the native calloc(0x64) byte block (`mem`) plus derived snapshots
  assert.deepEqual(FAMILY_ARRAY_FIELDS.Timing, ['mem', 'command', 'flags', 'frames']);
});

test('answer store (generated ONCE at setSwitchEvent(50) @0x41c90 — never at launch)', () => {
  assert.deepEqual([...ANSWER_FIELDS.ana.staticValue], [1, 2, 3, 4]); // _iAnalogKey_1 @0x8d4c0
  assert.deepEqual([...ANSWER_FIELDS.digi.staticValue], [9, 6, 1]);   // _iDigitKey_1 @0x8d4c8
  assert.equal(ANSWER_FIELDS.ana.store, 'analogKey0');
  assert.equal(ANSWER_FIELDS.digi.store, 'digitKey0');
});

test('ctx timer model: durations cited to Initialize branches; set() leaves it PAUSED (0x64d54)', () => {
  // 0x67bd0 `cmp r2,#0x04000000` / 0x67bd4 `beq 0x67c40`: slot 4 → 0x61A8
  // (0x67c48+0x67c50), slot 8 → 0x9C40 (0x67be0+0x67be8); 6 → 0x2710 @0x67c80,
  // 9 → 0x4E20 @0x67a98 (audit P2-TIMING-VARIANT).
  assert.deepEqual({ ...TIMER_DURATION_MS }, { 4: 25000, 6: 10000, 8: 40000, 9: 20000 });
  assert.deepEqual([...TIMED_SLOTS], [4, 6, 8, 9]); // intro-close TimerPause(0) set @0x680a4
});

test('screen metrics + frame order (MiniGame_Render @0x68620)', () => {
  assert.deepEqual({ ...MINIGAME_SCREEN }, { W: 240, H: 400, DEFAULT_OX: 120, DEFAULT_OY: 200 }); // _lcdG +0x4c/+0x4e; DM_Init 0x37e6c/0x37e64
  // DM_FillRectAlphaRGB @0x33d14 is a PERCENT (x255/100, no clamp — proven
  // 0x33d64..0x33de0); the native 0x50 @0x686e0 is 80 percent → 0.80 opaque.
  assert.equal(WASH_ALPHA_PCT, 0x50); // 80, the percent value
  assert.equal(rop2AlphaPct(WASH_ALPHA_PCT), 0.8); // the effective canvas fraction
  assert.notEqual(rop2AlphaPct(WASH_ALPHA_PCT), 0x50 / 0xff); // catches the OLD /0xff (31%) reading
  assert.throws(() => rop2AlphaPct(0xff), RangeError); // a BYTE in the percent slot is the scramble bug
  assert.equal(DRAW_FLAG_0x12, 0x12);    // 0x68678 — DrawImage flag, not alpha
  assert.deepEqual([...RENDER_ORDER], ['black-fill', 'room-backdrop', 'wash-0x50', 'hud', 'imb-backdrop', 'slot-content', 'popup-or-timer']);
});

test('LoadRes art tables (0x68810; "%s%02d"@0x85e20)', () => {
  assert.deepEqual([...SLOT_BG_INDEX], [0, 0, 2, 2, 4, 5, 6, 7, 4, 6]); // bg table 0x68854
  assert.deepEqual([...STATE_CALLOC], [76, 76, 7, 7, 100, 0, 20, 19, 100, 20]); // state table 0x68938
  assert.equal(bgRecord(4), 'i/IMG_MINI_04');
  assert.equal(bgRecord(9), 'i/IMG_MINI_06');
  assert.equal(imbRecord(-1), null);
  assert.equal(imbRecord(1), 'imb/IMG_MB_01');
  assert.equal(roomBackRecord(5), 'mt/IMG_M_05');
  // family extras — the INVERTED balance bindings settled vs spec-minigames:
  assert.equal(SLOT_ART[6].extras.timerStrip, 'i/IMG_STIMER'); // countdown = STIMER, not IMG_MINI_06_T
  assert.equal(SLOT_ART[6].extras.gbm, 'i/IMG_MINI_06_T');     // 06_T = the two 40×24 BUTTONS
  assert.equal(SLOT_ART[4].extras.timerStrip, 'i/IMG_STIMER');
  assert.equal(SLOT_ART[4].extras.gbm, 'i/IMG_MINI_04_T');     // 04_T = the 12-cell keypad
  assert.equal(SLOT_ART[5].extras.timerStrip, undefined);      // clock: no state, no timer
});

test('ART_CHILD_SIZES — numeric-only dims from manifest (NEVER open the rasters)', () => {
  const dims = (n) => ART_CHILD_SIZES[n].map(([w, h]) => `${w}x${h}`);
  assert.deepEqual(dims('i/IMG_MINI_00'), ['7x12', '100x12', '7x12']);
  assert.deepEqual(dims('i/IMG_MINI_02').slice(4), ['20x11', '25x14', '108x16']); // CLR / OK / digit strip
  assert.deepEqual(dims('i/IMG_MINI_04_T'), Array(12).fill('29x27')); // zones are 29 WIDE × 27 HIGH
  assert.deepEqual(dims('i/IMG_MINI_06'), ['7x7', '204x12']);         // cursor + track (the balance CURSOR is this)
  assert.deepEqual(dims('i/IMG_MINI_06_T'), ['40x24', '40x24']);      // the two arrow buttons
  assert.deepEqual(dims('i/IMG_MINI_07'), Array(16).fill('34x34'));
  assert.deepEqual(dims('i/IMG_STIMER'), ['77x9']);
  for (const name of ['imb/IMG_MB_00', 'imb/IMG_MB_01', 'imb/IMG_MB_03', 'imb/IMG_MB_05']) {
    assert.deepEqual(dims(name), ['174x206']); // only these four imbs exist (op20 backIdx 0/1/3/5)
  }
  assert.equal(ART_CHILD_SIZES['i/IMG_MINI_04_0'].length, 17); // sprite atlas frame count
});

test('RESOLVED geometry (spec-port/_resolved-unknowns.md §minigame-ctx-geometry) — one origin, derived imb size', () => {
  // ox/oy = _lcdG s16[+0x48]/[+0x4a] = screen centre, constant for EVERY slot —
  // DM_Initialize @0x37e6c/0x37e64 is the ONLY writer in the binary.
  assert.equal(MINIGAME_ORIGIN.ox, 120);
  assert.equal(MINIGAME_ORIGIN.oy, 200);
  assert.match(MINIGAME_ORIGIN.cite, /0x37e6c/);
  assert.match(MINIGAME_ORIGIN.cite, /0x5bec8/); // ElementPointXY is NOT a writer
  assert.match(MINIGAME_ORIGIN.cite, /dead store/); // ctx+0/+2 centring never read back
  // ctx+0x12/+0x14 ARE the imb IMAGE struct's own u16 w/h (GM_LoadImageResID
  // @0x4bfd8 copies the 6-byte header); all four imbs are 174×206.
  assert.equal(IMB_FRAME_SIZE.w, 174);
  assert.equal(IMB_FRAME_SIZE.h, 206);
  assert.match(IMB_FRAME_SIZE.cite, /0x4bfd8/);
  assert.match(IMB_FRAME_SIZE.cite, /0x688d8/); // −1 ⇒ calloc zeros stand
  // flag 0x12 = HCENTER|VCENTER (GM_CalcAnchor @0x4ad64, floor shifts) — both
  // backdrops centre at the origin; the imb top-left (33,97) FALLS OUT of it.
  assert.equal(BACKDROP_ANCHOR, 0x12);
  assert.deepEqual({ ...centerAnchorTopLeft(174, 206) }, { x: 33, y: 97 });
  assert.deepEqual({ ...centerAnchorTopLeft(240, 400) }, { x: 0, y: 0 });
  // backImgIdx changes ONLY whether the imb layer draws — never any zone offset:
  // same zone at the same absolute screen position for every slot (origin is a
  // constant). Assert the invariant directly:
  assert.equal(MINIGAME_ORIGIN.ox, MINIGAME_SCREEN.DEFAULT_OX);
  assert.equal(MINIGAME_ORIGIN.oy, MINIGAME_SCREEN.DEFAULT_OY);
});

test('create() ctx guard — named errors, never a fabricated answer (Step 2/3)', () => {
  for (const slot of [1, 3, 5]) {
    assert.throws(() => validateCreateCtx(slot, {}), Rop2AnswerRequiredError, `slot ${slot} needs ctx.answer`);
    assert.doesNotThrow(() => validateCreateCtx(slot, { answer: [-1, -1, -1, -1], rng: () => 0 }));
  }
  for (const slot of [4, 6, 8, 9]) {
    assert.throws(() => validateCreateCtx(slot, { answer: [] }), Rop2RngRequiredError, `slot ${slot} needs ctx.rng`);
  }
  assert.doesNotThrow(() => validateCreateCtx(0, {}));
  assert.doesNotThrow(() => validateCreateCtx(2, {}));
  assert.doesNotThrow(() => validateCreateCtx(7, {}));
});

test('touch contract: popup ≤2 shortcut key + INCLUSIVE zone test (0x6440c/0x64550, isPointInZone @0x5ba4c)', () => {
  assert.equal(TOUCH_POPUP_KEY, KEY.OK);
  const zone = { x: 10, y: 20, w: 40, h: 24 };
  assert.equal(pointInZone(10, 20, zone), true);    // top-left edge inclusive
  assert.equal(pointInZone(50, 44, zone), true);    // bottom-right edge inclusive (w,h)
  assert.equal(pointInZone(9, 20, zone), false);
  assert.equal(pointInZone(51, 44, zone), false);
});

test('DRAW_OPS allow-list is frozen (painter + modules share it)', () => {
  for (const op of ['fillRect', 'rect', 'strokeRect', 'fillBlend', 'roundRect', 'image', 'imageClip', 'effectImage', 'effectClip', 'sprite', 'cursor', 'pressFlash', 'finger', 'blackFill', 'roomBack', 'wash', 'hud', 'imb', 'roomTimer', 'popup']) {
    assert.ok(DRAW_OPS.includes(op), op);
  }
  // retired port inventions: the puzzle L-brackets / 34×3 half-alpha band
  // (Puzzle_drawCursor @0x65598 is 8 blended rects; the held cell is a 34×34
  // mode-3 fill @0x668d8) and the whole-strip countdown (three 7×9 clips).
  for (const op of ['brackets', 'tint', 'timerStrip']) assert.ok(!DRAW_OPS.includes(op), op);
});

test('ALPHA DOMAINS (spec-port/_alpha-scales.md) — *Pct percent, *255 byte, one field per op', () => {
  // percent family (DM_FillRectAlphaRGB @0x33d14 / DM_FillRoundRectRGB @0x36fb8
  // / drawPopupFrame_XYWH @0x62520 — x255/100 divide, NO clamp):
  assert.equal(rop2AlphaPct(0x50), 0.8);   // the wash/card 0x50 = 80%
  assert.equal(rop2AlphaPct(0x64), 1);     // a legitimate 100%
  assert.throws(() => rop2AlphaPct(0x50 / 0xff), RangeError); // the OLD fraction shape
  assert.throws(() => rop2AlphaPct(0xff), RangeError);        // byte-in-percent = non-monotonic wrap
  // byte family (GM_DrawEffect @0x4bee8 — opaque fast path cmpeq r3,#0xff):
  assert.equal(rop2AlphaByte(0xff), 1);    // effect OPAQUE is 0xff, not 100
  assert.equal(rop2AlphaByte(0x64), 100 / 255); // 0x64 in an effect slot = 39% — the missed-conversion smell
  assert.throws(() => rop2AlphaByte(256, 'x'), RangeError);          // the byte domain still bounds
  // the FIELD-NAME router every painter blit uses:
  assert.equal(rop2AlphaFraction({ alphaPct: 0x50 }), 0.8);
  assert.equal(rop2AlphaFraction({ alpha255: 0xff }), 1);
  assert.throws(() => rop2AlphaFraction({ alphaPct: 50, alpha255: 200 }), RangeError); // mixed
  assert.throws(() => rop2AlphaFraction({ alpha: 0.31 }), /no alpha field/);            // old bare-`alpha` fraction rejected
});
