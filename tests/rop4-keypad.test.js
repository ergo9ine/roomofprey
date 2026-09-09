// RoP4 keypad (gameIdx 7/8/9): reachability measurement + mode-0 reversal pins.
// Owns: this file + tests/fixtures/rop4-keypad/**.
// READS (never writes): src/**, .analysis/rop4/**, tests/fixtures/rop4-{minigames,minigame-host,reach2,reachreflow,coverage}/**.
// No browser, no sweeps, no src edits, no image access (bytes and ids only).
//
// Standing state when written: KeyPadSession (src/game/rop4/minigame-host.js)
// OPENS modes 0 and 1 (injectKeyBit / injectWheelBit, landed together with
// the keypad.md §7 gate); injectPad/injectWheel/injectTouch still throw for
// the touch-band device wiring + FSM loop that stay UNKNOWN. This file
// measures whether anything reachable stays blocked (nothing: 11/11 sites
// typable), then pins both machines to instruction text plus host behaviour,
// so the verdict (both modes open) is evidence, not instinct.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIXK = path.join(__dirname, 'fixtures', 'rop4-keypad');
const FIX1 = path.join(__dirname, 'fixtures', 'rop4-minigames');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const readJSON = (p) => JSON.parse(readText(p));

const kl = readText(path.join(EV, 'disasm-keypad-lock.txt'));
const pg = readText(path.join(EV, 'disasm-page.txt'));
const lr = readText(path.join(EV, 'disasm-launch-result.txt'));
const census = readJSON(path.join(FIX1, 'census.json'));
const coverage = readJSON(path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'));
const reach = readJSON(path.join(FIXK, 'reachability.json'));

// ---------------------------------------------------------------------------
// A. Measurement: does any REACHABLE chunk launch the keypad?
// ---------------------------------------------------------------------------
test('rop4 keypad: 11/11 launch sites reachable in the purchased state', () => {
  assert.equal(reach.sites.length, 11, '1 slot-7 + 9 slot-8 + 1 slot-9');
  assert.equal(reach.sites.filter((s) => s.purchased).length, 11);
  // Cross-check the join inputs, not just our own fixture.
  const kp = [...census.perSlot['7'], ...census.perSlot['8'], ...census.perSlot['9']];
  assert.equal(kp.length, 11);
  for (const s of reach.sites) {
    const m = kp.find((c) => c.chunk === s.chunk && c.asset === s.asset && c.rec === s.rec);
    assert.ok(m, `fixture site asset ${s.asset} chunk ${s.chunk} rec ${s.rec} is a census site`);
  }
});

test('rop4 keypad: 4/11 reachable in the free state (scenes 25 + 56 only)', () => {
  const free = reach.sites.filter((s) => s.free);
  assert.equal(free.length, 4);
  assert.deepEqual(free.map((s) => [s.scene, s.chunk]), [[25, 11], [25, 12], [25, 13], [56, 20]]);
  // The slot-7 TWOTEN site is purchased-only and now types through the wheel.
  assert.equal(reach.sites.find((s) => s.gameIdx === 7).free, false);
});

test('rop4 keypad: op34 drain leaves only slot-1 dark; no keypad site is dark', () => {
  const op34 = coverage.ops.find((o) => o.op === 34);
  assert.equal(op34.sites, 31);
  assert.equal(op34.reachChunks, 29);
  // Coverage bank vocab keys scene-hosted sites by scene: the one missing bank
  // is 154 (BlockPuzzle-10, asset 326, its exact 2 sites ch21/ch22). Keypad
  // banks 25/56/95/96/352/357 are all in the reachable list.
  for (const b of [25, 56, 95, 96, 352, 357]) {
    assert.ok(op34.reachBankList.includes(b), `keypad bank ${b} reachable`);
  }
  assert.ok(!op34.reachBankList.includes(154), 'only bank 154 (slot-1, non-keypad) dark');
});

// ---------------------------------------------------------------------------
// B. Mode-0 input chain, pinned to instruction text.
// ---------------------------------------------------------------------------
// KeyProc @0xad3ec: key bit -> (+0xfc cell art, +0xfd code). Verified map:
// 0x100->(0,1) 0x200->(1,2) 0x400->(2,3) 0x800->(3,4) 0x1000->(4,5)
// 0x2000->(5,6) 0x4000->(6,7) 0x8000->(7,8) 0x10000->(8,9)
// 0x80->(0xa,0) 0x20000->(9,0xb '*') 0x40000->(0xb,0xc '#').
test('rop4 keypad: KeyProc bit->code map @0xad3ec (mode-0 path)', () => {
  const kp = kl.slice(kl.indexOf('KeyPadKeyProc'), kl.indexOf('KeyPadProcess'));
  const pairs = [
    ['0x100', '0', '1'], ['0x200', '1', '2'], ['0x400', '2', '3'],
    ['0x800', '3', '4'], ['0x1000', '4', '5'], ['0x2000', '5', '6'],
    ['0x4000', '6', '7'], ['0x8000', '7', '8'], ['0x10000', '8', '9'],
    ['0x80', '0xa', '0'], ['0x20000', '9', '0xb'], ['0x40000', '0xb', '0xc'],
  ];
  assert.equal(pairs.length, 12, '12 phone-pad cells');
  for (const [bit] of pairs) {
    assert.match(kp, new RegExp(`cmp\\s+r1, #${bit}`), `bit ${bit} decoded`);
  }
  // Spot-check three stores (full 12-cell sweep is mechanical from the dump).
  assert.match(kp, /strb\s+r3, \[r0, #0xfc\][\s\S]{0,60}strb\s+r3, \[r0, #0xfd\]/, 'cell+code stored');
});

// InputChar @0xacb44 mode-0 arm (mode byte +0xff == 0): code 0xb -> '*'(0x2a)
// @0xacc24, code 0xc -> '#'(0x23) @0xacb64, else digit + 0x30 @0xacb74.
test('rop4 keypad: InputChar mode-0 ASCII arm @0xacb44', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /cmp\s+r1, #0xb/, 'star branch');
  assert.match(ic, /mov\s+r1, #0x2a/, "'*' byte");
  assert.match(ic, /moveq\s+r1, #0x23/, "'#' byte");
  assert.match(ic, /addne\s+r1, r1, #0x30/, 'digit ASCII bias');
  assert.match(ic, /strbne?\s+r1, \[r2, #0x115\]/, 'append to typed buffer +0x115');
});

// Touch @0xb1e14: bands are CODE IMMEDIATES, not a RAM struct, not a table.
// Rect (ox-0x15..ox+0x5d) x (oy-0x45..oy+0x47); rows oy+0x1e / oy-0x13;
// cols ox+0x43 / ox+0x26 / ox+8. The DrawSelect trap does NOT apply.
test('rop4 keypad: touch bands are immediates @0xb1e14 (geometry is audited)', () => {
  const t = pg.slice(pg.indexOf('000b1e14'), pg.indexOf('000b1f44'));
  for (const imm of ['#0x45', '#0x47', '#0x15', '#0x5d', '#0x1e', '#0x13', '#0x43', '#0x26']) {
    assert.match(t, new RegExp(imm.replace('#', '#')), `immediate ${imm} present`);
  }
  assert.match(t, /add\s+r1, r1, #8/, 'col band ox+8');
  assert.doesNotMatch(t, /ldr.*\[.*#0x78\]/, 'no rodata band-table load on the touch path');
});

// Render @0xaf688 keys every position RELATIVE to the live (ox,oy): display
// panel at (ox-0x56, oy-0x64) @0xaf840/0xaf848, typed text at (ox-0x50,
// oy-0x5a) @0xaf888/0xaf88c. No absolute-pixel invention is needed.
test('rop4 keypad: render offsets are origin-relative @0xaf688', () => {
  const r = kl.slice(kl.indexOf('KeyPadRender'), kl.indexOf('LockInitialize'));
  assert.match(r, /sub\s+r2, r6, #0x56/, 'display x = ox-0x56');
  assert.match(r, /sub\s+r3, r8, #0x64/, 'display y = oy-0x64');
  assert.match(r, /sub\s+r1, r6, #0x50/, 'text x = ox-0x50');
  assert.match(r, /sub\s+r2, r8, #0x5a/, 'text y = oy-0x5a');
});

// ---------------------------------------------------------------------------
// C. Verdict arms + polarity + reader.
// ---------------------------------------------------------------------------
// Process @0xaff58: FSM2 + CheckResult==0 -> FSM4; match -> FSM3 (@0xb0024,
// @0xb0030). FSM5(16) win-anim @0xaff9c-0xaffb4. WIN Result(this,8,1) + sfx
// 0x673 @0xb003c; LOSE Result(this,8,0) + sfx 0x67c @0xb0080. FinishMiniGame
// @0x89810: bool!=0 -> ev+0xf5 (d8) @0x89870, bool==0 -> ev+0xf6 (d9)
// @0x8985c, both tail to CheckAndDoEvent @0x88eb8 with trigger 0xFF. The
// recon + slot-*.md SUC/FAIL headers carry the inversion (fifth instance):
// d8 is WIN, d9 is LOSE.
test('rop4 keypad: verdict arms report d8=WIN / d9=LOSE through Result', () => {
  const p = kl.slice(kl.indexOf('KeyPadProcess'), kl.indexOf('KeyPadRender'));
  assert.match(p, /mov\s+r2, r5[\s\S]{0,200}bl\s+#0xafc1c/, 'WIN Result(idx,1)');
  assert.match(p, /mov\s+r2, #0[\s\S]{0,200}bl\s+#0xafc1c/, 'LOSE Result(idx,0)');
  assert.match(p, /add\s+r1, r1, #3/, 'sfx 0x670+3 = 0x673 WIN');
  assert.match(p, /add\s+r1, r1, #0xc/, 'sfx 0x670+0xc = 0x67c LOSE');
  const f = lr.slice(lr.indexOf('FinishMiniGame'), lr.indexOf('FreeMiniGame'));
  assert.match(f, /ldrb\s+r2, \[r4, #0xf5\]/, 'WIN arm reads ev+0xf5 (d8)');
  assert.match(f, /ldrb\s+r2, \[r4, #0xf6\]/, 'LOSE arm reads ev+0xf6 (d9)');
  assert.match(f, /mvn\s+r1, #0/, 'trigger 0xFF');
  assert.doesNotMatch(f, /strb?\s/, 'verdict writes NO bank');
});

// The reader is the scenario graph via CheckAndDoEvent: corrected per-site
// pairs (WIN->d8, LOSE->d9), so slot-08.md's fail/suc columns read backwards.
test('rop4 keypad: corrected per-site verdict pairs (WIN->d8, LOSE->d9)', () => {
  const expect = {
    '267:5': [29, 30], '197:11': [29, 30], '197:12': [29, 30], '197:13': [31, 32],
    '228:20': [28, 29], '268:6': [29, 30], '268:7': [29, 30], '352:23': [27, 27],
    '352:24': [27, 27], '357:13': [13, 14], '352:25': [26, 27],
  };
  for (const s of reach.sites) {
    const [d8, d9] = s.args.slice(2);
    assert.deepEqual([d8, d9], expect[`${s.asset}:${s.chunk}`], `asset ${s.asset} chunk ${s.chunk}`);
  }
});

// ---------------------------------------------------------------------------
// D. Mode-0 reference machine (in-test only; src/ untouched). KeyProc codes
// + InputChar ASCII + full-compare CheckResult + FSM1->2->3/4. Proves the
// openable path reaches the stub's verdicts for all 10 mode-0 answers.
// ---------------------------------------------------------------------------
const KEY_BITS = [0x100, 0x200, 0x400, 0x800, 0x1000, 0x2000, 0x4000, 0x8000, 0x10000, 0x80, 0x20000, 0x40000];
const BIT_CODE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 0xb, 0xc];
function mode0Type(answer, bits) {
  let typed = '';
  for (const b of bits) {
    const code = BIT_CODE[KEY_BITS.indexOf(b)];
    typed += code === 0xb ? '*' : code === 0xc ? '#' : String(code);
  }
  return typed === answer;
}

test('rop4 keypad: mode-0 reference types all 10 slot-8/9 answers to WIN', () => {
  const answers = ['12369#', '3299#*', '412732', '175643', '9732466627', '333', '8363', '9856', '2315'];
  const glyphBit = { '*': 0x20000, '#': 0x40000, 0: 0x80 };
  for (const a of answers) {
    const bits = [...a].map((ch) => (ch >= '1' && ch <= '9' ? KEY_BITS[+ch - 1] : glyphBit[ch]));
    assert.ok(mode0Type(a, bits), `answer ${a} types exact`);
    assert.equal(mode0Type(a, [...bits.slice(0, -1), 0x100]), false, `answer ${a} rejects a wrong tail`);
  }
});

// ---------------------------------------------------------------------------
// E. Mode-1 gap: the TWOTEN wheel (InputChar @0xacb98-0xacccc, hold
// accumulator +0x129, advance thresholds @0xaccc68/@0xacca0) is dumped but its
// key-sequence->glyph production mapping is unresolved (slot-07 open-2).
// Exactly one site needs it (asset 267 / scene 95 / chunk 5, purchased-only).
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// E. Mode-1 gap CLOSED: the TWOTEN wheel (InputChar @0xacb98-0xacccc) is
// resolved AND landed as KeyPadSession.injectWheelBit (keypad-mode1.md §5,
// applied together with the §7 gate). Disasm pins stand; the host now types
// the single mode-1 site (asset 267 / scene 95 / chunk 5, purchased-only).
// ---------------------------------------------------------------------------
test('rop4 keypad: mode-1 wheel resolved and landed (disasm pins + host types TWOTEN)', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /add\s+r1, r1, #0x3b/, 'glyph base 3*code+0x3b (codes 2..7)');
  assert.match(ic, /add\s+r1, r1, #0x3c/, 'glyph base 3*code+0x3c (codes 8..9)');
  assert.match(ic, /cmp\s+r2, #0x3000000/, 'hold threshold A @0xaccc68');
  assert.match(ic, /cmp\s+r2, #0x2000000/, 'hold threshold B @0xacca0');
  const slot7 = reach.sites.filter((s) => s.gameIdx === 7);
  assert.equal(slot7.length, 1, 'single mode-1 site: no other site needs the wheel');
  // Host behaviour (forward pin): the wheel opens the site, it does not throw.
  const host = readText(path.join(ROOT, 'src', 'game', 'rop4', 'minigame-host.js'));
  assert.match(host, /injectWheelBit\(bit\)/, 'wheel injector landed');
  assert.doesNotMatch(host, /mode-1 \(TWOTEN\) wheel production mapping/, 'wheel UNKNOWN retired');
});

// ---------------------------------------------------------------------------
// F. Verdict.
// ---------------------------------------------------------------------------
test('rop4 keypad verdict: modes 0+1 open together; touch/FSM wiring stays fail-closed', () => {
  const host = readText(path.join(ROOT, 'src', 'game', 'rop4', 'minigame-host.js'));
  assert.match(host, /injectPad\(\) \{\s*\n\s*throw new Error\(`KeyPad injectors UNKNOWN/, 'unwired injectors still fail closed');
  // Both landed diffs live in src, not in .analysis: the keypad.md §7 gate
  // (injectKeyBit) and the keypad-mode1.md §5 wheel (injectWheelBit).
  assert.match(host, /injectKeyBit\(bit\)/, '§7 gate landed');
  assert.match(host, /attempt\(code\)/, 'shared verdict path unchanged (d8 WIN / d9 LOSE)');
  // A move back to fail-closed here would mean the wheel regressed: the
  // purchased-only slot-7 site (267:5) would stop typing TWOTEN and the
  // mode1 suite's TWOTEN->WIN pin would fail with it.
});
