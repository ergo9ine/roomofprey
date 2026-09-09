// RoP4 minigames round 2: DoorBlock + Lock + Synchro + MicroScope fully reversed,
// KeyPad WIN/LOSE arms re-checked (internals NOT opened).
// Owns: this file + tests/fixtures/rop4-minigames2/**.
// READS (never writes): src/**, .analysis/rop4/**, tests/fixtures/rop4-minigames/**.
// No browser, no src writes, no image rendering (boards decode to bytes only).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIX2 = path.join(__dirname, 'fixtures', 'rop4-minigames2');
const FIX1 = path.join(__dirname, 'fixtures', 'rop4-minigames');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');
const LIB = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');

const readText = (p) => fs.readFileSync(p, 'utf8');
const readJSON = (p) => JSON.parse(readText(p));
const dm = readText(path.join(EV, 'disasm-door-micro.txt'));
const kl = readText(path.join(EV, 'disasm-keypad-lock.txt'));
const sy = readText(path.join(EV, 'disasm-synchro.txt'));
const pg = readText(path.join(EV, 'disasm-page.txt'));
const census = readJSON(path.join(FIX1, 'census.json'));
const lib = fs.readFileSync(LIB); // fileoff == vaddr (first PT_LOAD), as in round 1
const u8 = (a, n) => [...lib.subarray(a, a + n)];

const doorblock = readJSON(path.join(FIX2, 'doorblock.json'));
const lock = readJSON(path.join(FIX2, 'lock.json'));
const synchro = readJSON(path.join(FIX2, 'synchro.json'));
const micro = readJSON(path.join(FIX2, 'microscope.json'));

// ---------------------------------------------------------------------------
// A. DoorBlock (gameIdx 4): fixed pattern, window init, input, verdict arms.
// ---------------------------------------------------------------------------
test('rop4 doorblock: fixed door pattern 6/6 immediate stores @0xae9a4-0xae9b8', () => {
  const init = dm.slice(dm.indexOf('DoorBlockInitialize'), dm.indexOf('DoorBlockChange'));
  assert.match(init, /mov\s+r5, #0/, 'r5=0');
  assert.match(init, /mov\s+r6, #1/, 'r6=1');
  assert.match(init, /mov\s+r7, #2/, 'r7=2');
  const stores = [
    [/strb\s+r5, \[r4, #0x13e\]/, 0],
    [/strb\s+r6, \[r4, #0x13f\]/, 1],
    [/strb\s+r6, \[r4, #0x140\]/, 1],
    [/strb\s+r5, \[r4, #0x141\]/, 0],
    [/strb\s+r7, \[r4, #0x142\]/, 2],
    [/strb\s+r6, \[r4, #0x143\]/, 1],
  ];
  assert.equal(stores.length, 6);
  const vals = [];
  for (const [re, v] of stores) {
    assert.match(init, re, `pattern byte ${v}`);
    vals.push(v);
  }
  assert.deepEqual(vals, doorblock.fixedPattern, 'pairs (0,1),(1,0),(2,1)');
  assert.deepEqual(doorblock.fixedPatternPairs, [[0, 1], [1, 0], [2, 1]]);
});

test('rop4 doorblock: window types via CreateRanNum(0,3) + 3x UM_Rand(0,1)', () => {
  const init = dm.slice(dm.indexOf('DoorBlockInitialize'), dm.indexOf('DoorBlockChange'));
  assert.match(init, /mov\s+r2, r5/, 'lo=0 (r5)');
  assert.match(init, /mov\s+r3, #3/, 'count=3 window blocks');
  assert.match(init, /bl\s+#0xae840/, 'DoorBlockCreateRanNum call');
  const create = dm.slice(dm.indexOf('DoorBlockCreateRanNum'), dm.indexOf('DoorBlockKeyProc'));
  assert.match(create, /bl\s+#0xd286c/, 'UM_Rand inside CreateRanNum');
  const orients = init.match(/strb\s+r0, \[r4, #0x13[9bd]\]/g) || [];
  assert.equal(orients.length, 3, '3 orientation stores +0x139/+0x13b/+0x13d');
  const randCalls = init.match(/bl\s+#0xd286c/g) || [];
  assert.equal(randCalls.length, 3, '3x UM_Rand(0,1) for orientations');
});

test('rop4 doorblock: render slot tables 3/3 + 3/3 bytes @0xe6ce4/0xe6ce8', () => {
  assert.deepEqual(u8(0xe6ce4, 3), doorblock.renderSlotTables.xUnsigned);
  assert.deepEqual(u8(0xe6ce8, 3), doorblock.renderSlotTables.yUnsigned);
  const sx = u8(0xe6ce4, 3).map((b) => (b > 127 ? b - 256 : b));
  const syy = u8(0xe6ce8, 3).map((b) => (b > 127 ? b - 256 : b));
  assert.deepEqual(sx, [-42, -40, -36], 'x table signed');
  assert.deepEqual(syy, [7, 8, 23], 'y table signed');
  // Trailing pad byte each (4/4 with pad) — table extent, not content.
  assert.equal(lib[0xe6ce7], 0);
  assert.equal(lib[0xe6ceb], 0);
  const render = dm.slice(dm.indexOf('DoorBlockRender'), dm.indexOf('DoorBlockFinalize'));
  assert.match(render, /ldrsb\s+r3, \[r2, #0x74\]/, 'y loaded signed from +0x74 table');
  assert.match(render, /ldrsb\s+r2, \[r2, #0x70\]/, 'x loaded signed from +0x70 table');
});

test('rop4 doorblock: input map (next/prev/flip/submit + aliases)', () => {
  const kp = dm.slice(dm.indexOf('DoorBlockKeyProc'), dm.indexOf('DoorBlockProcess'));
  assert.match(kp, /cmp\s+r1, #0x800/, 'next cursor 0x800');
  assert.match(kp, /cmp\s+r1, #4/, 'next alias 4');
  assert.match(kp, /cmp\s+r1, #0x2000/, 'prev cursor 0x2000');
  assert.match(kp, /cmp\s+r1, #8/, 'prev alias 8');
  assert.match(kp, /cmp\s+r1, #0x8000/, 'flip 0x8000');
  assert.match(kp, /b\s+#0xaccd8/, 'flip tail-calls DoorBlockChange');
  assert.match(kp, /cmp\s+r1, #0x1000/, 'submit 0x1000');
  assert.match(kp, /cmp\s+r1, #0x10/, 'submit alias 0x10');
  assert.match(kp, /mov\s+r3, #2[\s\S]{0,160}strb\s+r3, \[r4, #0x130\]/, 'submit writes FSM 2');
  const ch = dm.slice(dm.indexOf('DoorBlockChange'), dm.indexOf('DoorBlockCreateRanNum'));
  assert.match(ch, /ldrsb\s+r3, \[r0, #1\]/, 'orientation load');
  assert.match(ch, /rsbs\s+r3, r3, #1/, 'orient = 1 - v');
  assert.match(ch, /movlo\s+r3, #0/, 'clamp (no wrap to -1)');
});

test('rop4 doorblock: WIN arm Result(1), LOSE arm Result(0) dead (FSM6 unwritten)', () => {
  const proc = dm.slice(dm.indexOf('DoorBlockProcess'), dm.indexOf('DoorBlockRender'));
  assert.match(proc, /cmp\s+r3, #6/, 'FSM dispatch 0..6');
  assert.match(proc, /addls\s+pc, pc, r3, lsl #2/, 'jump table');
  const win = proc.slice(proc.indexOf('000aff04'));
  assert.match(win, /mov\s+r5, #1/, 'win bool r5=1');
  assert.match(win, /mov\s+r2, r5/, 'win passes r2=1');
  assert.match(win, /bl\s+#0xafc1c/, 'win calls Result');
  assert.match(win, /mov\s+r1, #0x660[\s\S]{0,40}add\s+r1, r1, #0xd/, 'win sfx 0x66d');
  const lose = proc.slice(proc.indexOf('000afe08'), proc.indexOf('000afe34'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /b\s+#0xafc1c/, 'lose tail-branches to Result');
  assert.match(proc, /moveq\s+r3, #5/, 'FSM5 (win-anim) reachable');
  assert.doesNotMatch(
    proc,
    /mov\s+r3, #6[\s\S]{0,200}strb\s+r3, \[[^\]]+#0x130\]/,
    'no writer sets FSM 6 -> Result(0) arm dead',
  );
  const fsm2 = proc.slice(proc.indexOf('000afe6c'), proc.indexOf('000afe74'));
  assert.match(fsm2, /b\s+#0xac8fc/, 'FSM2 tails to shared CheckResult');
});

test('rop4 doorblock: touch injects 4 discrete keys (rect-disjoint, no bands)', () => {
  // Tails live past the 0xb2080 head (branches to 0xb2584+); search whole page.
  for (const key of ['#0x800', '#0x2000', '#0x1000', '#0x8000']) {
    assert.match(
      pg,
      new RegExp(`mov\\s+r1, ${key}[\\s\\S]{0,120}bl\\s+#0xad2bc`),
      `touch injects ${key} into DoorBlockKeyProc`,
    );
  }
});

test('rop4 doorblock: recon SUC/FAIL headers swapped (d8=21 is WIN)', () => {
  const site = census.perSlot['4'][0];
  assert.deepEqual(site.args, [4, 107, 21, 22], 'op34 width-4, d8=21 d9=22');
  // Corrected contract (round 1, FinishMiniGame bool1->f5<-d8): WIN routes to d8.
  assert.equal(site.args[2], 21, 'WIN event = d8 = 21, not recon "fail 21"');
  assert.equal(site.args[3], 22, 'LOSE event = d9 = 22, not recon "suc 22"');
});

// ---------------------------------------------------------------------------
// B. Lock dial (gameIdx 10): password decode, input, win + dead lose.
// ---------------------------------------------------------------------------
function lockGroups(s) {
  const out = [];
  for (let i = 0; i < s.length; i += 3) out.push([s[i], +(s[i + 1]), +(s[i + 2])]);
  return out;
}

test('rop4 lock: 7/7 sites, 4/4 distinct passwords, groups parse', () => {
  const sites = census.perSlot['10'];
  assert.equal(sites.length, 7, '7 op34 sites');
  const strs = sites.map((s) => s.str);
  assert.deepEqual([...new Set(strs)].sort(), ['R11L33R25', 'R13L34R21', 'R14L33R22', 'r99l99r99']);
  for (const s of sites) {
    assert.equal(s.args[0], 10);
    assert.equal(s.args.length, 4);
    assert.equal(s.str.length, 9, 'strlen 9 -> count 3');
  }
  assert.deepEqual(lockGroups('R14L33R22'), lock.passwords[0].groups);
  assert.deepEqual(lockGroups('R11L33R25'), lock.passwords[1].groups);
  assert.deepEqual(lockGroups('R13L34R21'), lock.passwords[2].groups);
  for (const p of ['R14L33R22', 'R11L33R25', 'R13L34R21']) {
    for (const [L, d1, d2] of lockGroups(p)) {
      assert.ok(L === 'R' || L === 'L', 'uppercase direction');
      assert.ok(d1 >= 0 && d1 <= 9 && d2 >= 0 && d2 <= 9, 'digit pair 00..99');
    }
  }
  // Decoy: lowercase matches neither 0x4c nor 0x52 branch -> win unreachable.
  assert.ok(!/[LR]/.test('r99l99r99'), 'decoy has no uppercase L/R');
  const decoy = sites.filter((s) => s.str === 'r99l99r99');
  assert.equal(decoy.length, 1);
  assert.equal(decoy[0].args[2], decoy[0].args[3], 'decoy route-regardless 25/25');
});

test('rop4 lock: SetPassword count=strlen/3, stride-3 groups, -0x30 digits', () => {
  const sp = kl.slice(kl.indexOf('LockSetPassword'), kl.indexOf('LockDecoding'));
  assert.match(sp, /bl\s+#0x36438/, 'strlen call');
  assert.match(sp, /strb\s+r3, \[r4, #0x1a0\]/, 'group count -> +0x1a0');
  assert.match(sp, /add\s+r5, r5, #3/, 'src stride 3');
  assert.match(sp, /add\s+r4, r4, #3/, 'dst stride 3');
  assert.match(sp, /strb\s+r2, \[r4, #0x1a1\]/, 'letter stored raw @+0x1a1');
  const digs = sp.match(/sub\s+r2, r2, #0x30/g) || [];
  assert.equal(digs.length, 2, 'two digit -0x30 decodes');
});

test('rop4 lock: decoding branches L=0x4c R=0x52, tens via x10', () => {
  const dc = kl.slice(kl.indexOf('LockDecoding'), kl.indexOf('LockKeyProc'));
  assert.match(dc, /add\s+r3, r3, r3, lsl #1/, 'group addr idx*3');
  assert.match(dc, /ldrb\s+r2, \[r3, #0x1a1\]/, 'group letter load');
  assert.match(dc, /cmp\s+r2, #0x4c/, "'L' branch");
  assert.match(dc, /cmp\s+r2, #0x52/, "'R' branch");
  assert.match(dc, /mov\s+r5, #0xa/, 'tens multiply x10');
  assert.match(dc, /mul\s+r4, r5, r4/, 'mul path (L)');
  assert.match(dc, /mul\s+ip, r4, ip/, 'mul path (R)');
  assert.match(dc, /mov\s+r3, #2/, 'all groups done -> FSM 2');
  assert.match(dc, /strb\s+r3, \[r0, #0x198\]/, 'FSM 2 stored');
});

test('rop4 lock: input keys digit-up/down + L/R turns, guarded by +0x2d0', () => {
  const kp = kl.slice(kl.indexOf('LockKeyProc'), kl.indexOf('LockProcess'));
  assert.match(kp, /cmp\s+r1, #0x800/, 'digit up');
  assert.match(kp, /cmp\s+r1, #0x2000/, 'digit down');
  assert.match(kp, /cmp\s+r1, #0x4000/, 'L turn');
  assert.match(kp, /cmp\s+r1, #0x10000/, 'R turn');
  assert.match(kp, /cmp\s+r2, #0x52[\s\S]{0,120}strbeq\s+r3, \[r4, #0x2d3\]/, 'R intent latches +0x2d3');
  assert.match(kp, /cmp\s+r3, #0x4c[\s\S]{0,120}strb\s+r2, \[r4, #0x2d3\]/, 'L intent latches +0x2d3');
  assert.match(kp, /ldrb\s+r3, \[r4, #0x2d0\][\s\S]{0,120}cmp\s+r3, #0/, 'turn-anim guard');
  assert.match(kp, /mov\s+r1, #0x660[\s\S]{0,30}add\s+r1, r1, #0xa/, 'digit sfx 0x66a');
  assert.match(kp, /mov\s+r1, #0x670[\s\S]{0,30}add\s+r1, r1, #0xd/, 'turn sfx 0x67d');
});

test('rop4 lock: WIN Result(1) @FSM2, LOSE Result(0) @FSM3 dead (FSM3 unwritten)', () => {
  const proc = kl.slice(kl.indexOf('LockProcess'), kl.indexOf('LockRender'));
  assert.match(proc, /cmp\s+r2, #3/, 'FSM dispatch 0..3');
  assert.match(proc, /addls\s+pc, pc, r2, lsl #2/, 'jump table (addls+4 = default)');
  assert.match(proc, /b\s+#0xafc8c/, 'default returns');
  const win = proc.slice(proc.indexOf('000afcb4'), proc.indexOf('000afcfc'));
  assert.match(win, /mov\s+r2, #1/, 'r2=1 staged');
  assert.match(win, /mov\s+r5, r2/, 'r5=1');
  assert.match(win, /mov\s+r2, r5/, 'win passes r2=1');
  assert.match(win, /b\s+#0xafc1c/, 'win tail-branches to Result');
  assert.match(win, /mov\s+r1, #0x660[\s\S]{0,40}add\s+r1, r1, #0xd/, 'win sfx 0x66d');
  const lose = proc.slice(proc.indexOf('000afc90'), proc.indexOf('000afcb4'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /b\s+#0xafc1c/, 'lose tail-branches to Result');
  const writers = proc.match(/strb\s+r3, \[r0, #0x198\]/g) || [];
  assert.equal(writers.length, 1, 'only FSM0->1 writer in process (decode writes FSM2)');
  assert.doesNotMatch(
    kl,
    /mov\s+r3, #3[\s\S]{0,300}strb\s+r3, \[r0, #0x198\]/,
    'no writer sets FSM 3 -> Result(0) arm dead',
  );
});

test('rop4 lock: touch maps 4 dial rects to the same 4 keys', () => {
  // Tails live past the 0xb1d9c head (branches to 0xb2428/0xb2574+); search whole page.
  for (const key of ['#0x800', '#0x2000', '#0x4000', '#0x10000']) {
    assert.match(
      pg,
      new RegExp(`mov\\s+r1, ${key}[\\s\\S]{0,120}bl\\s+#0xad0a4`),
      `touch injects ${key} into LockKeyProc`,
    );
  }
});

test('rop4 lock: digit art geometry without rendering (ox-0x42, oy-0x27, 72px lattice)', () => {
  const render = kl.slice(kl.indexOf('LockRender'), kl.indexOf('LockFinalize'));
  assert.match(render, /sub\s+r2, r2, #0x42/, 'digit x = ox-0x42');
  assert.match(render, /sub\s+r3, r3, #0x27/, 'digit y = oy-0x27');
  assert.match(render, /mov\s+r6, #0x48/, '0x48 = 72px anim lattice');
  assert.match(render, /mla\s+r3, r6, r3, r4/, 'strip index * 72');
});

// ---------------------------------------------------------------------------
// C. Synchro (gameIdx 5/6): caps, lives, gauge, verdict arms, record path.
// ---------------------------------------------------------------------------
test('rop4 synchro: 6/6 sites (2 cap-3 + 4 cap-15)', () => {
  assert.equal(census.perSlot['5'].length, 2, 'slot 5: 2 sites');
  assert.equal(census.perSlot['6'].length, 4, 'slot 6: 4 sites');
  for (const s of census.perSlot['5']) assert.deepEqual(s.args, [5, 49, 12, 13]);
  assert.deepEqual(
    census.perSlot['6'].map((s) => s.args),
    [[6, 71, 21, 22], [6, 71, 21, 22], [6, 22, 21, 22], [6, 22, 21, 22]],
  );
  assert.equal(synchro.sites.slot5.length + synchro.sites.slot6.length, 6);
});

test('rop4 synchro: init len 3, lives 5, gauge -10001, 30/30 buffers', () => {
  const init = sy.slice(sy.indexOf('SynchroInitialize'), sy.indexOf('SynchroNewGame'));
  assert.match(init, /mov\s+r2, #3[\s\S]{0,120}strb\s+r2, \[r0, #0x6b\]/, 'seq len 3 -> +0x6b');
  const ng = sy.slice(sy.indexOf('SynchroNewGame'), sy.indexOf('SynchroCreateRanNumber'));
  assert.match(ng, /mov\s+r3, #5[\s\S]{0,120}strb\s+r3, \[r0, #0xb8\]/, 'lives 5 -> +0xb8');
  assert.match(ng, /mvn\s+r3, #0x2700/, 'gauge idle mvn (part of -10001)');
  assert.match(ng, /sub\s+r3, r3, #0xe/, '-14 low part => -10001 total');
  assert.match(ng, /str\s+r3, \[r0, #0x8c\]/, 'gauge pos -> +0x8c');
  const memset = ng.match(/mov\s+r2, #0x1e/g) || [];
  assert.equal(memset.length, 2, 'two 30-byte (0x1e) memset fills');
  assert.match(ng, /add\s+r0, r4, #0x6d/, 'entered buffer +0x6d');
  assert.match(ng, /add\s+r0, r4, #0x4c/, 'answer buffer +0x4c');
});

test('rop4 synchro: digits UM_Rand(1,9) 0..len, adjacent-equal re-rolled', () => {
  const cn = sy.slice(sy.indexOf('SynchroCreateNumber'), sy.indexOf('SynchroKeyProc'));
  assert.match(cn, /cmp\s+r2, #0x1e0000/, '30-iteration memset loop');
  assert.match(cn, /mov\s+ip, #1/, 'rand lo=1');
  assert.match(cn, /mov\s+ip, #9/, 'rand hi=9');
  assert.match(cn, /ldrsb\s+r3, \[r0, #0x6b\]/, 'len from +0x6b');
  assert.match(cn, /bl\s+#0xaeb0c/, 'CreateRanNumber call');
  const cr = sy.slice(sy.indexOf('SynchroCreateRanNumber'), sy.indexOf('SynchroCreateNumber'));
  assert.match(cr, /bl\s+#0xd286c/, 'UM_Rand call');
  assert.match(cr, /cmp\s+r0, r3[\s\S]{0,60}beq\s+#0xaebb4/, 'equal-to-prev triggers re-roll');
});

test('rop4 synchro: WIN Result(1) on rounds cap, LOSE Result(0) on wrong prefix', () => {
  const proc = sy.slice(sy.indexOf('SynchroProcess'));
  assert.match(proc, /mov\s+r7, #1/, 'r7=1 staged in FSM3-wait block');
  assert.match(proc, /cmp\s+r3, #5[\s\S]{0,40}bne\s+#0xb025c/, 'idx6 live cap rounds==5');
  assert.match(proc, /cmp\s+r3, #3[\s\S]{0,40}bne\s+#0xb025c/, 'idx5 live cap rounds==3');
  const win = proc.slice(proc.indexOf('000b053c'), proc.indexOf('000b0560'));
  assert.match(win, /mov\s+r2, r7/, 'win passes r2=r7=1');
  assert.match(win, /b\s+#0xafc1c/, 'win tail-branches to Result');
  const lose = proc.slice(proc.indexOf('000b0560'), proc.indexOf('000b0580'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /b\s+#0xafc1c/, 'lose tail-branches to Result');
  const gage = sy.slice(sy.indexOf('SynchroGageCheck'), sy.indexOf('SynchroLightNextNum'));
  assert.match(gage, /subgt\s+r3, r3, #1/, 'lives decrement');
  assert.match(gage, /strbgt\s+r3, \[r4, #0xb8\]/, 'lives stored');
  assert.match(gage, /mov\s+r3, #4[\s\S]{0,120}strb\s+r3, \[r4, #0x48\]/, 'lives-out forces FSM4');
  assert.match(proc, /bne\s+#0xb0520/, 'FSM3 live gate -> win check');
  assert.match(proc, /bne\s+#0xb0560/, 'FSM4 live gate -> lose');
});

test('rop4 synchro: 15-round record path present (save + popup ids), roles adopted', () => {
  const proc = sy.slice(sy.indexOf('SynchroProcess'));
  assert.match(proc, /cmp\s+sl, #0xf/, '15-round compare');
  assert.match(proc, /bl\s+#0x8de30/, 'FS_SaveMiniGame call');
  assert.match(proc, /mov\s+lr, #0x55/, 'record popup id 0x55');
  assert.match(proc, /mov\s+lr, #0x56/, 'record popup id 0x56');
  assert.match(proc, /mov\s+ip, #0x57/, 'record popup id 0x57');
  assert.match(proc, /#0x1840/, 'save block gd+0x1840 base');
});

test('rop4 synchro: recon SUC/FAIL headers swapped on both slots', () => {
  assert.equal(census.perSlot['5'][0].args[2], 12, 'slot5 WIN = d8 = 12');
  assert.equal(census.perSlot['5'][0].args[3], 13, 'slot5 LOSE = d9 = 13');
  assert.equal(census.perSlot['6'][0].args[2], 21, 'slot6 WIN = d8 = 21');
  assert.equal(census.perSlot['6'][0].args[3], 22, 'slot6 LOSE = d9 = 22');
});

// ---------------------------------------------------------------------------
// D. MicroScope (gameIdx 2/3): display-only — variant table, scroll, NO verdict.
// ---------------------------------------------------------------------------
test('rop4 microscope: 2/2 sites, switch chain 800/801/802 picks variant', () => {
  assert.equal(census.perSlot['2'].length, 1);
  assert.equal(census.perSlot['3'].length, 1);
  assert.deepEqual(census.perSlot['2'][0].args, [2, 24, 24, 25]);
  assert.deepEqual(census.perSlot['3'][0].args, [3, 24, 24, 25]);
  const init = dm.slice(dm.indexOf('MicroScopeInitialize'), dm.indexOf('MicroScopeKeyProc'));
  const probes = init.match(/bl\s+#0x90428/g) || [];
  assert.equal(probes.length, 3, '3x GetSwitchEvent probes');
  assert.match(init, /mov\s+r1, #0x320/, 'switch 800 (0x320)');
  assert.match(init, /add\s+r1, r1, #1/, 'switch 801');
  assert.match(init, /add\s+r1, r1, #2/, 'switch 802');
  assert.match(init, /strbne\s+r7, \[r4, #0x2e5\]/, 'variant 0 default store');
  assert.match(init, /movne\s+r3, #1/, 'variant 1');
  assert.match(init, /movne\s+r3, #2/, 'variant 2');
  assert.match(init, /add\s+r2, r2, #5/, 'cell code = 5 + variant');
  assert.match(init, /strb\s+r2, \[r4, #0x2df\]/, 'cell code -> +0x2df');
});

test('rop4 microscope: pattern table 12/12 bytes, 3/3 variants x 4B', () => {
  assert.deepEqual(u8(0xe6c7c, 12), micro.patternBytes, 'exact bytes @0xe6c7c');
  for (let v = 0; v < 3; v += 1) {
    const row = u8(0xe6c7c + 4 * v, 4);
    assert.deepEqual(row, micro.variants[v].bytes, `variant ${v} 4/4 bytes`);
    assert.equal(row.length, 4);
    for (const b of row) assert.ok(b <= 9, `sample byte ${b} in 0..9 domain`);
  }
  const init = dm.slice(dm.indexOf('MicroScopeInitialize'), dm.indexOf('MicroScopeKeyProc'));
  assert.match(init, /asr #22/, 'variant stride x4 (lsl#24 then asr#22)');
  assert.match(init, /add\s+r1, r1, #8/, 'table starts at rodata +8');
  assert.match(init, /mov\s+r3, #4/, 'copy length r3=4');
  assert.match(init, /mov\s+r2, r3/, 'len -> r2');
  assert.match(init, /bl\s+#0x36378/, '4-byte copy call');
});

test('rop4 microscope: scroll clamp + 500x240 strip geometry (no rendering)', () => {
  const render = dm.slice(dm.indexOf('MicroScopeRender'), dm.indexOf('MicroScopeProcess'));
  assert.match(render, /sub\s+r3, r3, #0xc8/, 'clamp width 200 (0xc8)');
  assert.match(render, /sub\s+r2, sl, #0x64/, 'origin ox-100');
  assert.match(render, /sub\s+r3, sb, #0x64/, 'origin oy-100');
  const kp = dm.slice(dm.indexOf('MicroScopeKeyProc'), dm.indexOf('MicroScopeRender'));
  assert.match(kp, /sub\s+r2, r2, #0x28/, 'pan -0x28');
  assert.match(kp, /add\s+r2, r2, #0x28/, 'pan +0x28');
  assert.match(kp, /cmp\s+r3, #2/, 'mode gate reads +0x2e2');
  assert.match(kp, /cmp\s+r3, #3/, 'advance limit 3 (both idx 2/3)');
  assert.match(kp, /moveq\s+r3, #3/, 'limit eq path');
  assert.match(kp, /movne\s+r3, #0/, 'non-2/3 limit 0 (dead today)');
});

test('rop4 microscope: NO Result call in the family — recon SUC/FAIL vacuous', () => {
  const fam = dm.slice(dm.indexOf('MicroScopeInitialize'));
  assert.doesNotMatch(fam, /0xafc1c/, 'no MiniGame::Result call anywhere in MicroScope');
  const proc = dm.slice(dm.indexOf('MicroScopeProcess'), dm.indexOf('MicroScopeFinalize'));
  assert.match(proc, /bx\s+lr/, 'process is a stub (bx lr)');
  // Operands are still stored by op34, but no verdict ever dispatches them.
  assert.equal(census.perSlot['2'][0].args[2], 24, 'd8 stored, never dispatched');
  assert.equal(census.perSlot['2'][0].args[3], 25, 'd9 stored, never dispatched');
});

// ---------------------------------------------------------------------------
// E. KeyPad (gameIdx 7/8/9): WIN/LOSE arms re-checked; internals NOT opened.
// ---------------------------------------------------------------------------
test('rop4 keypad: WIN Result(1) + sfx 0x673, LOSE Result(0) + sfx 0x67c', () => {
  const win = kl.slice(kl.indexOf('000b003c'), kl.indexOf('000b0080'));
  assert.match(win, /mov\s+r5, #1/, 'win bool r5=1');
  assert.match(win, /mov\s+r2, r5/, 'win passes r2=1');
  assert.match(win, /bl\s+#0xafc1c/, 'win calls Result');
  assert.match(win, /mov\s+r1, #0x670[\s\S]{0,40}add\s+r1, r1, #3/, 'win sfx 0x673');
  const lose = kl.slice(kl.indexOf('000b0080'), kl.indexOf('MiniGame_KeyPadRender'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /bl\s+#0xafc1c/, 'lose calls Result');
  assert.match(lose, /mov\s+r1, #0x670[\s\S]{0,60}add\s+r1, r1, #0xc/, 'lose sfx 0x67c');
  // Mapping note (binary-verified arms + round-1 contract): WIN -> d8.
  assert.equal(census.perSlot['7'][0].args[2], 29, 'slot7 WIN = d8 = 29');
  assert.equal(census.perSlot['8'][0].args[2], 29, 'slot8 (a197) WIN = d8 = 29');
  assert.equal(census.perSlot['9'][0].args[2], 26, 'slot9 WIN = d8 = 26');
  // KeyPad switch-pad answers live at fixed rodata strings (binary-verified).
  assert.deepEqual(
    [...lib.subarray(0xe6d28, 0xe6d2d)].map((b) => String.fromCharCode(b)).join(''),
    '8363\x00',
  );
  assert.deepEqual(
    [...lib.subarray(0xe6d30, 0xe6d35)].map((b) => String.fromCharCode(b)).join(''),
    '9856\x00',
  );
  assert.deepEqual(
    [...lib.subarray(0xe6d38, 0xe6d3d)].map((b) => String.fromCharCode(b)).join(''),
    '2315\x00',
  );
});
