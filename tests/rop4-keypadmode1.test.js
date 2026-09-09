// RoP4 keypad MODE 1 (slot 7, TWOTEN wheel): key-sequence -> glyph production.
// Owns: this file + tests/fixtures/rop4-keypadmode1/**.
// READS (never writes): src/**, .analysis/rop4/**,
// tests/fixtures/rop4-{minigames,keypad,coverage}/**. No browser, no sweeps,
// no src edits, no image access (bytes and ids only).
//
// Standing state when written: RESOLVED on paper AND LANDED in src. The
// multi-tap production map (@0xacb98-0xacccc) is derived below with an address
// per step; the win/lose arms are derived from Result bool immediates, not
// recon labels; the reader contract matches mode 0. The host opens mode 1
// via injectWheelBit (keypad-mode1.md §5, applied together with the keypad.md
// §7 gate); injectPad/injectWheel/injectTouch still throw for the touch-band
// wiring + FSM loop that stay UNKNOWN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KeyPadSession } from '../src/game/rop4/minigame-host.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIXM1 = path.join(__dirname, 'fixtures', 'rop4-keypadmode1');
const FIXK = path.join(__dirname, 'fixtures', 'rop4-keypad');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const readJSON = (p) => JSON.parse(readText(p));

const kl = readText(path.join(EV, 'disasm-keypad-lock.txt'));
const sh = readText(path.join(EV, 'disasm-shell.txt'));
const lr = readText(path.join(EV, 'disasm-launch-result.txt'));
const wheel = readJSON(path.join(FIXM1, 'wheel.json'));
const reach = readJSON(path.join(FIXK, 'reachability.json'));

// ---------------------------------------------------------------------------
// Reference model: faithful port of KeyPadInputChar @0xacb44 mode-1 branch
// (@0xacb98-0xacccc). State offsets are the binary's: +0xfe last code
// (init -1 @0xae3e8), +0x129 tap counter (init 0), +0x12a write pos (init 0).
// One call == one latched keypress (+0xfd is cleared on every mode-1 exit and
// KeyProc is latched by +0xfb, so there is no per-frame hold component: the
// recon's "hold-to-cycle / -/+ stepper" prose is wrong; this is multi-tap).
// ---------------------------------------------------------------------------
function freshWheel() {
  return { last: -1, acc: 0, pos: 0, buf: new Array(0x14).fill(0xff) };
}
function wheelPress(st, code) {
  if (code <= 1) return; // @0xacb98 cmp r1,#1; bxle lr
  const base = code <= 7 ? 3 * code + 0x3b : 3 * code + 0x3c; // @0xacc08 / @0xacbdc
  if (st.last === -1) { // @0xacba0-0xacc3c first-press path (cmn r3,#1)
    st.last = code;
    st.buf[st.pos] = base + st.acc; // acc == 0
    st.acc += 1; // @0xacbf4
    return;
  }
  if (code !== st.last) { // @0xacbac bne -> new-key path @0xacbb4
    st.pos = (st.pos + 1) & 0xff; // @0xacbc0
    st.last = code; // @0xacbc8
    st.acc = 0; // @0xacbd0
    st.buf[st.pos] = base; // ip == 0 @0xacbbc
    st.acc = 1;
    return;
  }
  // Same key @0xacc50: codes 7/9 take the @0xaccc68 gate, the rest @0xacca0.
  const lim = code === 7 || code === 9 ? 3 : 2;
  if (st.acc <= lim) { // @0xaccc8 rewrite: byte = base + acc at SAME pos
    st.buf[st.pos] = base + st.acc;
    st.acc += 1;
  } else { // advance: pos++, acc = 0, write base + 0
    st.pos = (st.pos + 1) & 0xff;
    st.acc = 0;
    st.buf[st.pos] = base;
    st.acc = 1;
  }
}
const byteStr = (st, len) => String.fromCharCode(...st.buf.slice(0, len));

// ---------------------------------------------------------------------------
// A. Instruction text pins: guard, bases, thresholds, state offsets.
// ---------------------------------------------------------------------------
test('rop4 keypadmode1: mode-1 guard ignores codes <= 1 @0xacb98', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /cmp\s+r1, #1/, 'guard immediate (NOT <= 0: cells 1 and 0 dead)');
  assert.match(ic, /bxle\s+lr/, 'early return, no write');
});

test('rop4 keypadmode1: glyph bases 3*code+0x3b / +0x3c with state offsets', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /add\s+r1, r1, r1, lsl #1/, 'base is 3*code');
  assert.match(ic, /add\s+r1, r1, #0x3b/, 'codes 1..7 base @0xacc10');
  assert.match(ic, /add\s+r1, r1, #0x3c/, 'codes 8..9 base @0xacbe6');
  assert.match(ic, /\[r0, #0xfe\]/, 'last-code cell +0xfe');
  assert.match(ic, /\[r0, #0x129\]/, 'tap counter +0x129');
  assert.match(ic, /\[r0, #0x12a\]/, 'write position +0x12a');
  assert.match(ic, /strb\s+ip, \[r2, #0x115\]/, 'glyph byte lands in typed buffer +0x115');
});

test('rop4 keypadmode1: thresholds @0xaccc68 (7/9) and @0xacca0 (rest)', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /cmp\s+r2, #0x3000000/, 'gate A: stay iff acc <= 3 @0xaccc68');
  assert.match(ic, /cmp\s+r2, #0x2000000/, 'gate B: stay iff acc <= 2 @0xacca0');
  // Selector above the gates: codes 7 and 9 are the 4-tap group.
  assert.match(ic, /cmp\s+r1, #7[\s\S]{0,80}cmpne\s+r1, #9/, '7/9 selector @0xacc50');
});

// ---------------------------------------------------------------------------
// B. Production map: 3-tap groups + 4-tap groups (classic phone pad in ASCII:
// 2:ABC 3:DEF 4:GHI 5:JKL 6:MNO 7:PQRS 8:TUV 9:WXYZ).
// ---------------------------------------------------------------------------
test('rop4 keypadmode1: single taps produce the group heads', () => {
  const heads = { 2: 'A', 3: 'D', 4: 'G', 5: 'J', 6: 'M', 7: 'P', 8: 'T', 9: 'W' };
  for (const [code, ch] of Object.entries(heads)) {
    const st = freshWheel();
    wheelPress(st, +code);
    assert.equal(String.fromCharCode(st.buf[0]), ch, `code ${code} -> ${ch}`);
  }
  assert.deepEqual(wheel.groups, { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ' }, 'fixture groups match');
});

test('rop4 keypadmode1: tap cycling + thresholds (3rd stays, 4th advances; 7/9 shift by one)', () => {
  const st = freshWheel();
  for (const c of [6, 6, 6]) wheelPress(st, c);
  assert.equal(String.fromCharCode(st.buf[0]), 'O', '6,6,6 -> O, same pos');
  assert.equal(st.pos, 0, 'no advance within the 3-tap window');
  wheelPress(st, 6);
  assert.equal(st.pos, 1, '4th tap of 6 advances (@0xacca0 acc>=3)');
  assert.equal(String.fromCharCode(st.buf[1]), 'M', 'new position restarts at base');

  const st7 = freshWheel();
  for (const c of [7, 7, 7, 7]) wheelPress(st7, c);
  assert.equal(String.fromCharCode(st7.buf[0]), 'S', '7 x4 -> S, same pos (@0xaccc68 acc<=3 stays)');
  assert.equal(st7.pos, 0, '7 holds its position through the 4th tap');
  wheelPress(st7, 7);
  assert.equal(st7.pos, 1, '5th tap of 7 advances');
  assert.equal(String.fromCharCode(st7.buf[1]), 'P', 'new position restarts at base');

  const st9 = freshWheel();
  for (const c of [9, 9, 9, 9]) wheelPress(st9, c);
  assert.equal(String.fromCharCode(st9.buf[0]), 'Z', '9 x4 -> Z');
  wheelPress(st9, 9);
  assert.equal(st9.pos, 1, '5th tap of 9 advances');
});

test('rop4 keypadmode1: codes 0 and 1 are dead; new keys advance one position', () => {
  const st = freshWheel();
  wheelPress(st, 1);
  wheelPress(st, 0);
  assert.equal(st.pos, 0, 'no position consumed');
  assert.equal(st.last, -1, 'last-code cell untouched');
  assert.equal(st.buf[0], 0xff, 'buffer untouched');
  wheelPress(st, 8);
  wheelPress(st, 3);
  assert.equal(st.pos, 1, 'different key advances exactly one position');
  assert.equal(byteStr(st, 2), 'TD', 'heads accumulate in order');
});

// ---------------------------------------------------------------------------
// C. The answer string: 8 | 9 | 6,6,6 | 8 | 3,3 | 6,6 -> "TWOTEN" (10 presses).
// ---------------------------------------------------------------------------
test('rop4 keypadmode1: TWOTEN press sequence produces the answer bytes', () => {
  const st = freshWheel();
  for (const c of wheel.twoten_presses) wheelPress(st, c);
  assert.deepEqual(wheel.twoten_presses, [8, 9, 6, 6, 6, 8, 3, 3, 6, 6], 'fixture sequence pinned');
  assert.equal(byteStr(st, 6), 'TWOTEN', 'T(8) W(9) O(6x3) T(8) E(3x2) N(6x2)');
  assert.equal(st.pos, 5, 'six positions filled');
  assert.equal(byteStr(st, 6), wheel.answer, 'matches the op34 string verbatim');
});

test('rop4 keypadmode1: a wrong tail poisons the buffer (full-compare @0xac970)', () => {
  const cs = sh.slice(sh.indexOf('MiniGame_CheckResult'), sh.indexOf('MiniGame_CheckResult') + 4000);
  assert.match(cs, /ldrb\s+r3, \[r4, #0x115\]/, 'typed byte +0x115 @0xac984');
  assert.match(cs, /ldrb\s+r2, \[r4, #0x101\]/, 'answer byte +0x101');
  const st = freshWheel();
  for (const c of [8, 9, 6, 6, 6, 8, 3, 3, 6, 3]) wheelPress(st, c);
  assert.equal(byteStr(st, 6), 'TWOTEM', 'stray 3 after 6 opens a new position; [5] stays M');
  assert.notEqual(byteStr(st, 6), wheel.answer, 'full compare rejects it');
});

// ---------------------------------------------------------------------------
// D. Arms (DERIVED) + reader (SHARED with mode 0).
// ---------------------------------------------------------------------------
// @0xb003c passes bool 1 (mov r2,r5 with r5=1) + sfx 0x673 -> WIN;
// @0xb0080 passes bool 0 (mov r2,#0) + sfx 0x67c -> LOSE. FinishMiniGame
// @0x89810: bool!=0 -> ev+0xf5 (d8) @0x89870, ==0 -> ev+0xf6 (d9) @0x89880,
// tail to CheckAndDoEvent @0x88eb8 trigger 0xFF, zero bank stores. The FSM
// never consults +0xff, so mode 1 shares mode 0's arms and reader exactly.
// Site 267:5 args are [7,18,29,30]: d8=29, d9=30 ->
// WIN dispatches ev 29, LOSE dispatches ev 30. slot-07.md's
// "fail 29 / suc 30" header reads backwards (inversion instance five).
test('rop4 keypadmode1: WIN is @0xb003c/d8, LOSE is @0xb0080/d9 (derived)', () => {
  const p = kl.slice(kl.indexOf('KeyPadProcess'), kl.indexOf('KeyPadRender'));
  assert.match(p, /mov\s+r2, r5[\s\S]{0,200}bl\s+#0xafc1c/, 'WIN Result(idx,1) @0xb003c');
  assert.match(p, /mov\s+r2, #0[\s\S]{0,200}bl\s+#0xafc1c/, 'LOSE Result(idx,0) @0xb0080');
  assert.match(p, /add\s+r1, r1, #3/, 'sfx 0x670+3 = 0x673 WIN');
  assert.match(p, /add\s+r1, r1, #0xc/, 'sfx 0x670+0xc = 0x67c LOSE');
  const f = lr.slice(lr.indexOf('FinishMiniGame'), lr.indexOf('FreeMiniGame'));
  assert.match(f, /ldrb\s+r2, \[r4, #0xf5\]/, 'bool!=0 -> ev+0xf5 (d8)');
  assert.match(f, /ldrb\s+r2, \[r4, #0xf6\]/, 'bool==0 -> ev+0xf6 (d9)');
  assert.match(f, /mvn\s+r1, #0/, 'trigger 0xFF');
  assert.doesNotMatch(f, /strb?\s/, 'verdict writes NO bank');
  const site = reach.sites.find((s) => s.gameIdx === 7);
  assert.deepEqual(site.args, wheel.site.args, 'single mode-1 site 267:5');
  assert.deepEqual([site.args[2], site.args[3]], [wheel.arms.win.event, wheel.arms.lose.event], 'WIN->d8=29, LOSE->d9=30');
});

test('rop4 keypadmode1: mode-1 answers flow through the shared reader contract', () => {
  const st = freshWheel();
  for (const c of wheel.twoten_presses) wheelPress(st, c);
  const good = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  const r1 = good.attempt(byteStr(st, 6));
  assert.equal(r1.trigger, 0xff, 'trigger 0xFF');
  assert.equal(r1.event, 29, 'WIN -> d8');
  assert.equal(r1.bool, true, 'bool!=0 arm');
  const bad = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  const r2 = bad.attempt('TWOTED');
  assert.equal(r2.event, 30, 'LOSE -> d9');
  assert.equal(r2.bool, false, 'bool==0 arm');
});

// ---------------------------------------------------------------------------
// E. Verdict: resolved on paper AND landed in src. The host wheel types the
// site to WIN and rejects mutations to LOSE through the shared reader.
// ---------------------------------------------------------------------------
test('rop4 keypadmode1 verdict: wheel landed; TWOTEN wins to d8, mutations lose to d9', () => {
  const host = readText(path.join(ROOT, 'src', 'game', 'rop4', 'minigame-host.js'));
  assert.match(host, /injectWheelBit\(bit\)/, 'wheel injector landed (diff applied)');
  assert.doesNotMatch(host, /mode-1 \(TWOTEN\) wheel production mapping/, 'wheel UNKNOWN retired');
  assert.match(host, /injectWheel\(\) \{\s*\n\s*throw new Error\(`KeyPad injectors UNKNOWN/, 'unwired injectWheel() still fails closed');
  // Forward behaviour pins: drive the REAL host injector, not the reference
  // model above. Bit map mirrors the §7 gate (KEY_BITS/BIT_CODES shared).
  const bitFor = (code) => KeyPadSession.KEY_BITS[KeyPadSession.BIT_CODES.indexOf(code)];
  const good = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  let r = true;
  wheel.twoten_presses.forEach((c, k) => {
    r = good.injectWheelBit(bitFor(c));
    if (k < wheel.twoten_presses.length - 1) assert.equal(r, true, `press ${k + 1} consumes without verdict (tail provisional)`);
  });
  assert.deepEqual(r, { trigger: 0xff, event: 29, bool: true }, 'TWOTEN -> WIN d8, trigger 0xFF');
  const bad = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  let q = true;
  for (const c of [8, 9, 6, 6, 6, 8, 3, 3, 6, 3]) q = bad.injectWheelBit(bitFor(c));
  assert.deepEqual(q, { trigger: 0xff, event: 30, bool: false }, 'mutant tail -> LOSE d9');
  const dead = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  assert.equal(dead.injectWheelBit(bitFor(1)), true, 'code 1 dead @0xacb98');
  assert.equal(dead.injectWheelBit(bitFor(0)), true, 'code 0 dead @0xacb98');
  assert.deepEqual(dead._wheelBuf, [], 'dead codes consume no position');
  assert.throws(() => new KeyPadSession({ gameIdx: 8, answer: '8363', winEvt: 29, loseEvt: 30 }).injectWheelBit(bitFor(8)), /mode-1 only/, 'wheel rejects mode 0');
  // A move back to fail-closed here would mean the wheel regressed: 267:5
  // could no longer reach its WIN arm (ev 29) and the keypad suite's
  // "modes 0+1 open together" pin would fail with it.
  assert.equal(reach.sites.filter((s) => s.gameIdx === 7).length, 1, 'one site needs the wheel');
  assert.equal(reach.sites.find((s) => s.gameIdx === 7).free, false, 'purchased-only: closure blocks nothing free');
});
