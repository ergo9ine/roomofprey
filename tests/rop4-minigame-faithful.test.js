// RoP4 minigame faithfulness vs NATIVE (pack 4 only — never a sibling's mapping).
// Owns: this file + tests/fixtures/rop4-minigame-faithful/**.
// READS (never writes): src/game/rop4/minigame-host.js, the APK-native word
// fixture below. No browser, no src writes, no images (addresses/words only).
//
// Native ground: roomofprey4_64bit_v6.apk :: assets/guest/libroomofprey4.arm32
// (file offset == evidence address; fixture holds raw LE32 words read there).
// Every mapping below is re-derived in-test from those words with a tiny
// ARM branch decoder — including the PC+8 jump-table rule that mis-filed
// df2128 (the `b` in the addls+4 slot is the out-of-range DEFAULT, not case 0).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  launchMinigame,
  BlockPuzzleSession,
  MicroScopeSession,
  DoorBlockSession,
  SynchroSession,
  KeyPadSession,
  LockSession,
} from '../src/game/rop4/minigame-host.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIX = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'fixtures', 'rop4-minigame-faithful', 'native-words.json'), 'utf8'));
const W = Object.fromEntries(
  Object.entries(FIX.words).map(([k, v]) => [parseInt(k, 16), parseInt(v, 16)]));

/** Target of an ARM `b`/`bl`/cond-branch word at `addr` (PC reads addr+8). */
function branchTarget(addr) {
  const w = W[addr];
  assert.ok(((w >>> 25) & 0x7) === 0x5, `word @0x${addr.toString(16)} is a branch`);
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + (off << 2)) >>> 0;
}

/** ARM rotated-immediate value of a data-processing word (for cmp immediates). */
function rotImm(w) {
  const rot = ((w >>> 8) & 0xf) * 2;
  const imm = w & 0xff;
  return ((imm >>> rot) | (imm << (32 - rot))) >>> 0;
}

// ---------------------------------------------------------------------------
// 1. MiniGame::Initialize @0xb26d0 dispatch: `cmp r0,#0xa; addls pc,pc,r0,lsl#2`
//    at 0xb2708/0xb270c. PC+8 => table starts 0xb2714; 0xb2710 is the DEFAULT.
// ---------------------------------------------------------------------------
test('p4 native Initialize: guard is cmp #0xa + addls (11 cases 0..10)', () => {
  assert.equal(W[0xb2708], 0xe350000a); // cmp r0, #0xa
  assert.equal(W[0xb270c], 0x908ff100); // addls pc, pc, r0, lsl #2
});

test('p4 native Initialize: DEFAULT is the addls+4 slot (PC+8 trap check)', () => {
  const def = branchTarget(0xb2710);
  assert.equal(def, 0xb2768); // common epilogue (LoadRes @0xb262c lives there)
  assert.notEqual(def, branchTarget(0xb2714)); // DEFAULT is NOT case 0
});

test('p4 native Initialize: 11 indices dispatch to 6 family bodies', () => {
  const cases = [];
  for (let i = 0; i <= 10; i += 1) cases.push(branchTarget(0xb2714 + 4 * i));
  assert.deepEqual(cases, [
    0xb27cc, 0xb27cc, // 0,1
    0xb27d8, 0xb27d8, // 2,3
    0xb27e4, // 4
    0xb27f0, 0xb27f0, // 5,6
    0xb27fc, 0xb27fc, 0xb27fc, // 7,8,9
    0xb2794, // 10
  ]);
});

test('p4 native Initialize: each body calls its family init (bl targets)', () => {
  assert.equal(branchTarget(0xb27d0), 0xaea2c); // 0/1 BlockPuzzle
  assert.equal(branchTarget(0xb27dc), 0xae06c); // 2/3 MicroScope
  assert.equal(branchTarget(0xb27e8), 0xae944); // 4 DoorBlock
  assert.equal(branchTarget(0xb27f4), 0xaec98); // 5/6 Synchro
  assert.equal(branchTarget(0xb2818), 0xae3d8); // 7/8 KeyPad (9 via 0xb2820 arm)
  assert.equal(branchTarget(0xb2844), 0xae3d8); // 9 KeyPad (extra-arg arm)
  assert.equal(branchTarget(0xb279c), 0xae2a8); // 10 Lock
});

// ---------------------------------------------------------------------------
// 2. Corroboration: Process @0xb0818 and CheckResult @0xac8fc agree.
// ---------------------------------------------------------------------------
test('p4 native Process @0xb0818: same 0..10 partition, same families', () => {
  assert.equal(W[0xb082c], 0xe350000a); // cmp r0, #0xa
  assert.equal(W[0xb0830], 0x908ff100); // addls pc, pc, r0, lsl #2
  assert.equal(branchTarget(0xb0834), 0xb08ac); // DEFAULT, not case 0
  const cases = [];
  for (let i = 0; i <= 10; i += 1) cases.push(branchTarget(0xb0838 + 4 * i));
  assert.deepEqual(cases, [
    0xb0870, 0xb0870, 0xb087c, 0xb087c, 0xb0888, 0xb0894,
    0xb0894, 0xb08a0, 0xb08a0, 0xb08a0, 0xb0864,
  ]);
});

test('p4 native CheckResult @0xac8fc: arms exist only for idx 4..9', () => {
  assert.equal(W[0xac910], 0xe2433004); // sub r3, r3, #4
  assert.equal(W[0xac914], 0xe3530005); // cmp r3, #5
  assert.equal(W[0xac918], 0x908ff103); // addls pc, pc, r3, lsl #2
  assert.equal(branchTarget(0xac91c), 0xac968); // DEFAULT, not case 4
  const cases = [];
  for (let i = 0; i < 6; i += 1) cases.push(branchTarget(0xac920 + 4 * i));
  assert.deepEqual(cases, [0xac9f8, 0xac938, 0xac938, 0xac970, 0xac970, 0xac970]);
});

// ---------------------------------------------------------------------------
// 3. Launch wiring: op34 @0x8b814 width 4, d8->f5 (WIN), d9->f6 (LOSE).
// ---------------------------------------------------------------------------
test('p4 native op34: width 4, [ev+0xf4]:=0, d8->f5, d9->f6', () => {
  assert.equal(W[0x8b824], 0xe5c460f4); // strb r6, [r4, #0xf4] (r6 = 0)
  assert.equal(W[0x8b82c], 0xe3a01004); // mov r1, #4 (GetFuncByteToken width)
  assert.equal(W[0x8b834], 0xe5d420d8); // ldrb r2, [r4, #0xd8]
  assert.equal(W[0x8b838], 0xe5d430d9); // ldrb r3, [r4, #0xd9]
  assert.equal(W[0x8b840], 0xe5c420f5); // strb r2, [r4, #0xf5] (d8 -> WIN cell)
  assert.equal(W[0x8b844], 0xe5c430f6); // strb r3, [r4, #0xf6] (d9 -> LOSE cell)
});

test('p4 native operand store: GetFuncByteToken writes ev+0xd6 first', () => {
  assert.equal(W[0x874d0], 0xe5c600d6); // strb r0, [r6, #0xd6]
});

test('p4 native FinishMiniGame: bool0->f6, bool1->f5, both tail CheckAndDoEvent', () => {
  assert.equal(W[0x89854], 0xe3560000); // cmp r6, #0 (verdict bool)
  assert.equal(W[0x89858] & 0xff000000, 0x1a000000); // bne -> win arm
  assert.equal(branchTarget(0x89858), 0x89870);
  assert.equal(W[0x89860], 0xe5d420f6); // lose arm reads ev+0xf6
  assert.equal(W[0x89874], 0xe5d420f5); // win arm reads ev+0xf5
  assert.equal(branchTarget(0x8986c), 0x88eb8); // CheckAndDoEvent
  assert.equal(branchTarget(0x89880), 0x88eb8); // CheckAndDoEvent
});

// ---------------------------------------------------------------------------
// 4. Port agreement: gameIdx 0..10 families match the native 1:1.
// ---------------------------------------------------------------------------
const FAMILY_CLS = {
  0: BlockPuzzleSession, 1: BlockPuzzleSession,
  2: MicroScopeSession, 3: MicroScopeSession,
  4: DoorBlockSession,
  5: SynchroSession, 6: SynchroSession,
  7: KeyPadSession, 8: KeyPadSession, 9: KeyPadSession,
  10: LockSession,
};

function launchData(i) {
  if (i <= 1) return { row: [1, 4, 7, 2, 5, 8, 3, 6, 0] };
  if (i === 10) return { password: 'R14L33R22' };
  return {};
}

test('port launchMinigame(0..10) builds the native family for every index', () => {
  for (let i = 0; i <= 10; i += 1) {
    const s = launchMinigame({ gameIdx: i, winEvt: 0x11, loseEvt: 0x22, data: launchData(i) });
    assert.ok(s instanceof FAMILY_CLS[i], `gameIdx ${i} -> ${FAMILY_CLS[i].name}`);
  }
});

test('port verdict wiring: true->winEvt(d8), false->loseEvt(d9), exactly once', () => {
  const s = launchMinigame({ gameIdx: 0, winEvt: 0x11, loseEvt: 0x22, data: launchData(0) });
  const win = s.resolve(true);
  assert.equal(win.event, 0x11);
  assert.equal(win.trigger, 0xff);
  assert.equal(s.resolve(false), null); // latched: silent no-op like bxne lr
  const t = launchMinigame({ gameIdx: 5, winEvt: 0x33, loseEvt: 0x44, data: {} });
  t.lives = 1;
  t.answer = [9];
  t.injectDigit(1); // wrong prefix, last life -> lose
  assert.equal(t.dispatches[0].event, 0x44);
});

test('port MicroScope (2/3) has no verdict path, like the native (no CheckResult arm)', () => {
  for (const i of [2, 3]) {
    const s = launchMinigame({ gameIdx: i, winEvt: 1, loseEvt: 2, data: {} });
    assert.throws(() => s.resolve(true), /no verdict/);
    assert.deepEqual(s.closeWithoutVerdict(), { verdict: null, dispatched: null });
  }
});

test('port rejects gameIdx outside native 0..10 (fail-closed; native DEFAULT is the 0xb2768 epilogue)', () => {
  assert.throws(() => launchMinigame({ gameIdx: 11, data: {} }), RangeError);
  assert.throws(() => launchMinigame({ gameIdx: -1, data: {} }), RangeError);
});

// ---------------------------------------------------------------------------
// 5. KeyPad mode split inside @0xae3d8: 8/9 -> mode 0, 7 -> mode 1.
// ---------------------------------------------------------------------------
test('p4 native KeyPadInitialize: idx9 and idx8 both branch to the mode-0 arm', () => {
  assert.equal(rotImm(W[0xae408]), 0x90000); // cmp (idx<<16), 9<<16
  assert.equal(branchTarget(0xae40c), 0xae440);
  assert.equal(rotImm(W[0xae41c]), 0x80000); // cmp (idx<<16), 8<<16
  assert.equal(branchTarget(0xae420), 0xae440);
  assert.equal(W[0xae448], 0xe3a01000); // mode-0 arm: mov r1, #0
  assert.equal(W[0xae42c], 0xe3a01001); // fallthrough (idx 7): mov r1, #1
});

test('port KeyPad mode matches native (7 -> 1, 8/9 -> 0)', () => {
  assert.equal(launchMinigame({ gameIdx: 7, data: {} }).mode, 1);
  assert.equal(launchMinigame({ gameIdx: 8, data: {} }).mode, 0);
  assert.equal(launchMinigame({ gameIdx: 9, data: {} }).mode, 0);
});

// ---------------------------------------------------------------------------
// 6. Dialogue bonus: tap-advance arm calls SetCurLineLength @0x848c4.
// ---------------------------------------------------------------------------
test('p4 native dialogue tap path: 0x85920-50 arm bls SetCurLineLength @0x848c4', () => {
  assert.equal(W[0x85924], 0xe3520000); // cmp r2, #0 (stage-complete test)
  assert.equal(branchTarget(0x85940), 0x848c4); // bl SetCurLineLength
  assert.equal(W[0x83e40] >>> 16, 0xe92d); // DrawTextFrame prologue: push
});
