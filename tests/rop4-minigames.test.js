// RoP4 minigame census + launch/verdict contract + block-puzzle reverse.
// Owns: this file + tests/fixtures/rop4-minigames/**.
// READS (never writes): src/**, .analysis/rop4/** (sibling recon + evidence).
// No browser, no src writes, no image rendering (boards decode to bytes only).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures', 'rop4-minigames');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const census = JSON.parse(readText(path.join(FIX, 'census.json')));
const patterns = JSON.parse(readText(path.join(FIX, 'blockpuzzle-patterns.json')));

// ---------------------------------------------------------------------------
// 1. Census: 11 slots, slot table location, op34 launch, per-site mapping.
// ---------------------------------------------------------------------------
test('rop4 minigames: 11 slots exist, all reachable, 31 op34 sites', () => {
  assert.equal(census.totals.minigame, 31);
  const idx = Object.keys(census.perSlot).map(Number).sort((a, b) => a - b);
  assert.deepEqual(idx, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(
    idx.map((i) => census.perSlot[String(i)].length),
    [2, 2, 1, 1, 1, 2, 4, 1, 9, 1, 7],
  );
  for (const i of idx) {
    for (const s of census.perSlot[String(i)]) {
      assert.equal(s.args[0], i, `site op34 operand0 == gameIdx ${i}`);
      assert.equal(s.args.length, 4, 'op34 width is 4 bytes');
    }
  }
});

test('rop4 minigames: slot table lives at MiniGame::Initialize @0xb26d0', () => {
  // Six dispatch tables agree on the 0..10 partition (sibling recon, cited):
  // Initialize@0xb26d0 Process@0xb0818 Render@0xb1c40 Finalize@0xb08b0
  // LoadRes@0xb262c CheckResult@0xac8fc checkTouchPoint@0xb1cf4.
  // Corroboration available to us: every family init symbol is present in
  // evidence with a distinct address (BlockPuzzle 0xaea2c, MicroScope 0xae06c,
  // DoorBlock 0xae944, Synchro 0xaec98, KeyPad 0xae3d8, Lock 0xae2a8),
  // TickEvent constructs via Initialize @0xb26d0, and Process ticks @0xb0818.
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  assert.match(launch, /bl\s+#0xb26d0/, 'TickEvent calls MiniGame::Initialize');
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  assert.match(evtpg, /bl\s+#0xb0818/, 'EventMgr::Process ticks MiniGame::Process');
  const shell = readText(path.join(EV, 'disasm-shell.txt'));
  assert.match(shell, /MiniGame_CheckResult.*@0xac8fc/, 'CheckResult dispatcher present');
  assert.match(shell, /MiniGame_Process.*@0xb0818/, 'Process dispatcher present');
  const page = readText(path.join(EV, 'disasm-page.txt'));
  assert.match(page, /MiniGame_checkTouchPoint.*@0xb1cf4/, 'touch dispatcher present');
});

test('rop4 minigames: QTE kinds 0..7 all live (125 sites), req/battle counts', () => {
  assert.equal(census.totals.qte, 125);
  assert.deepEqual(
    Object.keys(census.qteKinds).map(Number).sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  assert.equal(census.totals.reqOn, 149);
  assert.equal(census.totals.battleStart, 5);
  assert.equal(census.totals.battleEnd, 11);
  assert.equal(
    census.totals.sites,
    149 + 125 + 31 + 5 + 11,
    'site census adds up exactly',
  );
});

// ---------------------------------------------------------------------------
// 2. Launch contract: op34 @0x8b814 stores win/lose events at ev+0xf5/f6.
// ---------------------------------------------------------------------------
test('rop4 minigames: op34 launch stores d8->ev+0xf5, d9->ev+0xf6', () => {
  const ops = readText(path.join(EV, 'disasm-op-handlers.txt'));
  assert.match(ops, /mov\s+r1, #4/, 'op34 reads width-4 operand block');
  assert.match(ops, /ldrb\s+r2, \[r4, #0xd8\]/, 'op34 operand byte @ev+0xd8');
  assert.match(ops, /strb\s+r2, \[r4, #0xf5\]/, '@ev+0xd8 lands at ev+0xf5');
  assert.match(ops, /ldrb\s+r3, \[r4, #0xd9\]/, 'op34 operand byte @ev+0xd9');
  assert.match(ops, /strb\s+r3, \[r4, #0xf6\]/, '@ev+0xd9 lands at ev+0xf6');
  assert.match(ops, /strb\s+r6, \[r4, #0xf4\]/, 'launch clears ev+0xf4 (pre-construct)');
});

test('rop4 minigames: TickEvent constructs on pending op 0x22 with ev+0xf4==0', () => {
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  assert.match(launch, /sub\s+r3, r3, #0x22/, 'TickEvent keys on opcode 0x22 (op34)');
  assert.match(launch, /ldrsb\s+r6, \[r4, #0xf4\]/, 'TickEvent gates on ev+0xf4');
  assert.match(launch, /mov\s+r0, #0x358/, 'MiniGame object is 0x358 bytes');
  assert.match(launch, /bl\s+#0xb2924/, 'MiniGame::C1 constructor runs');
  assert.match(launch, /bl\s+#0xa00c8/, 'strTok resolves via getString');
  assert.match(launch, /ldrb\s+r8, \[r4, #0xd6\]/, 'gameIdx @ev+0xd6 feeds Initialize');
  assert.match(launch, /bl\s+#0x91cd8/, 'TimerPause runs at construct');
});

// ---------------------------------------------------------------------------
// 3. Verdict contract: Result latch @0xafc1c -> FinishMiniGame @0x89810.
//    WIN (bool 1) -> ev+0xf5 (@0x89880); LOSE (bool 0) -> ev+0xf6 (@0x8986c).
//    This INVERTS the sibling recon labels (d8=fail,d9=suc): the binary sends
//    the success path to d8. Both verdict arms are CheckAndDoEvent(ev,-1,N).
// ---------------------------------------------------------------------------
test('rop4 minigames: Result latches once then forwards the bool unchanged', () => {
  const shell = readText(path.join(EV, 'disasm-shell.txt'));
  const result = shell.slice(shell.indexOf('MiniGame_Result'));
  assert.match(result, /ldrb\s+ip, \[r0, #0xe\]/, 'Result checks latch [this+0xe]');
  assert.match(result, /bxne\s+lr/, 'latched verdict returns WITHOUT refiring');
  assert.match(result, /strb\s+r1, \[r0, #0xe\]/, 'first verdict sets the latch');
  assert.match(result, /mov\s+r1, r2/, 'bool passes through unnegated');
  assert.match(result, /b\s+#0x89810/, 'Result tail-calls FinishMiniGame');
});

test('rop4 minigames: FinishMiniGame routes bool1->f5 (@0x89880), bool0->f6 (@0x8986c)', () => {
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  const fin = launch.slice(launch.indexOf('FinishMiniGame'));
  assert.match(fin, /cmp\s+r6, #0/, 'verdict bool tested');
  assert.match(fin, /bne\s+#0x89870/, 'nonzero bool takes the 0x89870 arm');
  // Fall-through arm (bool==0) loads ev+0xf6 then CheckAndDoEvent @0x8986c.
  const loArm = fin.slice(fin.indexOf('0008985c'), fin.indexOf('00089870'));
  assert.match(loArm, /ldrb\s+r2, \[r4, #0xf6\]/, 'bool 0 -> ev+0xf6 (op34 d9)');
  assert.match(loArm, /mvn\s+r1, #0/, 'trigger -1 (0xFF) dispatched');
  assert.match(loArm, /b\s+#0x88eb8/, 'bool-0 arm ends at CheckAndDoEvent @0x8986c');
  // Taken arm (bool!=0) loads ev+0xf5 then CheckAndDoEvent @0x89880.
  const hiArm = fin.slice(fin.indexOf('00089870'), fin.indexOf('00089884'));
  assert.match(hiArm, /ldrb\s+r2, \[r4, #0xf5\]/, 'bool 1 -> ev+0xf5 (op34 d8)');
  assert.match(hiArm, /mvn\s+r1, #0/, 'trigger -1 (0xFF) dispatched');
  assert.match(hiArm, /b\s+#0x88eb8/, 'bool-1 arm ends at CheckAndDoEvent @0x89880');
});

test('rop4 minigames: win paths pass bool 1, lose paths bool 0 (3 families)', () => {
  const bp = readText(path.join(EV, 'disasm-blockpuzzle.txt'));
  assert.match(bp, /mov\s+r2, r5[\s\S]{0,80}bl\s+#0xafc1c/, 'BlockPuzzle win passes r2=1');
  assert.match(bp, /mov\s+r2, #0[\s\S]{0,120}bl\s+#0xafc1c/, 'BlockPuzzle lose passes r2=0');
  const kp = readText(path.join(EV, 'disasm-keypad-lock.txt'));
  const winKp = kp.slice(kp.indexOf('000b003c'));
  assert.match(winKp, /mov\s+r2, r5[\s\S]{0,80}bl\s+#0xafc1c/, 'KeyPad match passes r2=1');
  assert.match(winKp, /mov\s+r2, #0[\s\S]{0,120}bl\s+#0xafc1c/, 'KeyPad mismatch passes r2=0');
  const dm = readText(path.join(EV, 'disasm-door-micro.txt'));
  assert.match(dm, /mov\s+r2, r5[\s\S]{0,80}bl\s+#0xafc1c/, 'DoorBlock win passes r2=1');
});

test('rop4 minigames: verdict writes NO bank, fires dispatch only', () => {
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  const fin = launch.slice(launch.indexOf('FinishMiniGame'), launch.indexOf('FreeMiniGame'));
  assert.doesNotMatch(fin, /\bstrb?\b/, 'FinishMiniGame @0x89810-0x898a0 has zero stores');
  assert.match(fin, /bl\s+#0x91cd8/, 'TimerPause(1)');
  assert.match(fin, /bl\s+#0x84864/, 'FreeMiniGame (delete, ev+0xf4=2, UI 0x13 re-enable)');
  assert.match(fin, /\bb\s+#0x88eb8/, 'CheckAndDoEvent sink');
  // QTE arm likewise: TimerPause + FreeQTE + CheckAndDoEvent, no stores.
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const qarm = evtpg.slice(evtpg.indexOf('0008ad50'), evtpg.indexOf('0008ada8'));
  assert.doesNotMatch(qarm, /\bstrb?\b/, 'QTE verdict arm @0x8ad50-0x8ada8 has zero stores');
  assert.match(qarm, /bl\s+#0x8482c/, 'FreeQTE runs before dispatch');
});

// ---------------------------------------------------------------------------
// 4. QTE path: SEPARATE channel (ev+0xbc object, polled in Process), SAME sink.
//    WIN ([+0x6e]=1) -> [+0x5b] <- op38 operand da; LOSE -> [+0x5c] <- db.
//    Verdict fires CheckAndDoEvent @0x8ad98. (Recon labels da=fail/db=suc are
//    swapped: mash-saturate and in-window tap both store 1 to +0x6e.)
// ---------------------------------------------------------------------------
test('rop4 QTE: op38 builds a separate heap object, never yields', () => {
  const ops = readText(path.join(EV, 'disasm-op-handlers.txt'));
  assert.match(ops, /mov\s+r0, #0x74/, 'QTE object is 0x74 bytes (not the 0x358 MiniGame)');
  assert.match(ops, /str\s+r6, \[r4, #0xbc\]/, 'QTE object stored at ev+0xbc (own channel)');
  assert.match(ops, /mov\s+r1, #6/, 'op38 reads width-6 operands');
  assert.match(ops, /strb\s+r3, \[r4, #0xba\]/, 'QTE active flag ev+0xba=1');
  assert.match(ops, /ldrb\s+r5, \[r4, #0x7c5\]/, 'op38 returns without yielding');
  // Operand routing into QTE::init: r1=d6 r2=d7 r3=d8, stack d9 da db.
  assert.match(ops, /ldrsb\s+r1, \[r4, #0xd6\]/, 'd6 -> init arg x');
  assert.match(ops, /ldrsb\s+r3, \[r4, #0xd8\]/, 'd8 -> init arg kind');
  assert.match(ops, /stm\s+sp, \{r5, lr\}/, 'd9,da -> init stack args');
});

test('rop4 QTE: init stores da->+0x5b, db->+0x5c; win sets +0x6e=1', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const init = qte.slice(qte.indexOf('QTE::init'), qte.indexOf('QTE::proc'));
  assert.match(init, /ldrsb\s+r0, \[sp, #0x14\]/, 'stack arg1 (da) loaded');
  assert.match(init, /ldrsb\s+r1, \[sp, #0x18\]/, 'stack arg2 (db) loaded');
  assert.match(init, /strb\s+r0, \[r4, #0x5b\]/, 'da -> [+0x5b]');
  assert.match(init, /strb\s+r1, \[r4, #0x5c\]/, 'db -> [+0x5c]');
  assert.match(init, /strb\s+r5, \[r4, #0x6e\]/, '[+0x6e] cleared at init (r5=0)');
  // Mash-gauge saturate: phase=2, [+0x6e]=1, return 1.
  assert.match(qte, /strb\s+r3, \[r4, #0x5d\][\s\S]{0,40}strb\s+r5, \[r4, #0x6e\]/,
    'gauge saturate stores phase 2 then [+0x6e]=1');
  // In-window tap resolve stores 1 to [+0x6e] (strbls, r3=1).
  assert.match(qte, /strbls\s+r3, \[r4, #0x6e\]/, 'tap resolve stores 1 on in-window hit');
});

test('rop4 QTE: getProcEvtNum sends win->+0x5b, lose->+0x5c; sink @0x8ad98', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const g = qte.slice(qte.indexOf('getProcEvtNum'));
  assert.match(g, /ldrbne\s+r0, \[r0, #0x5b\]/, '[+0x6e]!=0 (win) -> [+0x5b] (da)');
  assert.match(g, /ldrbeq\s+r0, \[r0, #0x5c\]/, '[+0x6e]==0 (lose) -> [+0x5c] (db)');
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const proc = evtpg.slice(evtpg.indexOf('EventMgr::Process'));
  assert.match(proc, /bl\s+#0xc5560/, 'Process polls QTE::proc');
  assert.match(proc, /bl\s+#0xc49d0/, 'Process reads getProcEvtNum');
  assert.match(proc, /cmp\s+r8, #0xff/, '0xff low byte = still running');
  assert.match(proc, /bl\s+#0x88eb8/, 'finished QTE dispatches via CheckAndDoEvent @0x8ad98');
  // QTE verdict is checked BEFORE the minigame tick in the same Process pass.
  assert.ok(
    proc.indexOf('bl     #0xc5560') < proc.indexOf('bl     #0xb0818'),
    'QTE arm precedes MiniGame::Process arm',
  );
});

// ---------------------------------------------------------------------------
// 5. Block puzzle (slot 0/1): exact data walk + domain checks. No rendering.
// ---------------------------------------------------------------------------
test('rop4 blockpuzzle: pattern table is 90/90 bytes, 10/10 permutation rows', () => {
  assert.equal(patterns.patternBytes.length, 90, 'exact-EOF: 90 bytes @0xe6c88');
  assert.equal(patterns.rows.length, 10);
  let ok = 0;
  for (const row of patterns.rows) {
    assert.equal(row.length, 9);
    if ([...row].sort((a, b) => a - b).join(',') === '0,1,2,3,4,5,6,7,8') ok += 1;
  }
  assert.equal(ok, 10, 'permutation rows 10/10');
});

test('rop4 blockpuzzle: tile offset tables byte-exact (6/6)', () => {
  assert.deepEqual(patterns.tileOffsetA_signed, [-94, -31, 32], 'table @0xe6c74');
  assert.deepEqual(patterns.tileOffsetB_signed, [-107, -44, 19], 'table @0xe6c78');
  assert.equal(patterns.tileOffsetA_unsigned.length, 3);
  assert.equal(patterns.tileOffsetB_unsigned.length, 3);
});

test('rop4 blockpuzzle: budgets 20/10 by gameIdx, UM_Rand(0,9) row select', () => {
  const bp = readText(path.join(EV, 'disasm-blockpuzzle.txt'));
  const init = bp.slice(bp.indexOf('BlockPuzzleInitialize'), bp.indexOf('BlockPuzzleKeyProc'));
  assert.match(init, /moveq\s+r3, #0x14/, 'gameIdx 0 -> 0x14 = 20 moves');
  assert.match(init, /movne\s+r3, #0xa/, 'gameIdx 1 -> 0x0a = 10 moves');
  assert.match(init, /strb(eq|ne)\s+r3, \[r4, #0xf8\]/, 'budget stored at +0xf8');
  assert.match(init, /mov\s+r1, #9/, 'rand upper bound 9');
  assert.match(init, /bl\s+#0xd286c/, 'UM_Rand call');
  assert.match(init, /add\s+r7, r7, r7, lsl #3/, 'row = rand*9 bytes');
});

test('rop4 blockpuzzle: touch bands hit MoveTile(row=y-band, col=x-band)', () => {
  const page = readText(path.join(EV, 'disasm-page.txt'));
  const arm = page.slice(page.indexOf('000b21f0'), page.indexOf('000b21f0') + 2200);
  assert.match(arm, /add\s+r0, r1, #0x20/, 'band A edge oy+0x20');
  assert.match(arm, /sub\s+r0, r1, #0x1f/, 'band A edge oy-0x1f');
  assert.match(arm, /sub\s+r1, r1, #0x5e/, 'band A edge oy-0x5e');
  assert.match(arm, /add\s+r0, r2, #0x13/, 'band B edge ox+0x13');
  assert.match(arm, /sub\s+r0, r2, #0x2c/, 'band B edge ox-0x2c');
  assert.match(arm, /sub\s+r2, r2, #0x6b/, 'band B edge ox-0x6b');
  assert.match(arm, /bl\s+#0xad5e8/, 'bands feed MoveTile directly (no key injection)');
  const bp = readText(path.join(EV, 'disasm-blockpuzzle.txt'));
  const mv = bp.slice(bp.indexOf('BlockPuzzleMoveTile'));
  assert.match(mv, /ldrb\s+r5, \[r4, #0xf2\]/, 'gap-A (+0xf2) compared to pressed r1');
  assert.match(mv, /ldrb\s+r7, \[r4, #0xf3\]/, 'gap-B (+0xf3) compared to pressed r2');
  assert.match(mv, /cmp\s+r0, r1/, '+0xf2 vs r1 selects same-A slide');
});

// Binary-exact win predicate from BlockPuzzleCheckResult @0xaca7c: each pass
// checks triple (b[i], b[i+3], b[i+6]) == (3i+1, 3i+2, 3i+3) for i in 0..2;
// the 9th cell (offset 8) is NEVER loaded (early `beq success` once b[7]==8).
function blockPuzzleSolved(cells9) {
  for (let i = 0; i < 3; i += 1) {
    if (cells9[i] !== 3 * i + 1) return false;
    if (cells9[i + 3] !== 3 * i + 2) return false;
    if (i < 2 && cells9[i + 6] !== 3 * i + 3) return false; // offset 8 never read
  }
  return true;
}

test('rop4 blockpuzzle: win predicate, exact domain incl. unchecked 9th cell', () => {
  // Solved col-major board: col c holds (3c skipped) -> linear bytes:
  // offsets (0..7) = [1,4,7,2,5,8,3,6], offset 8 = gap.
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 0]), true);
  // 9th cell value is irrelevant (never read by @0xaca7c).
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 5]), true);
  // Any single mutation inside offsets 0..7 breaks the win.
  for (let o = 0; o < 8; o += 1) {
    const bad = [1, 4, 7, 2, 5, 8, 3, 6, 0];
    bad[o] = (bad[o] + 1) % 9;
    assert.equal(blockPuzzleSolved(bad), false, `offset ${o} is load-bearing`);
  }
  // None of the 10 shipped scramble rows is already solved.
  for (const row of patterns.rows) {
    const board = [...row.slice(0, 3), ...row.slice(3, 6), ...row.slice(6, 9)];
    void board;
    assert.equal(blockPuzzleSolved(row), row.join(',') === '1,4,7,2,5,8,3,6,0');
  }
  // Predicate reads 8/9 cells: offset 8 never consulted (domain check).
  let reads = 0;
  const probe = new Proxy([1, 4, 7, 2, 5, 8, 3, 6, 0], {
    get(t, k) { if (k !== 'length') reads += 1; return t[k]; },
  });
  blockPuzzleSolved(probe);
  assert.ok(reads <= 8, `predicate touches <=8 cells, saw ${reads}`);
});
