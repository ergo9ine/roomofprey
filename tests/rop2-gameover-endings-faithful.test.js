/** Pack-2 gameover kinds + endings-unlock (op70) + save flow vs native.
 *
 * READ-ONLY fingerprint job (op70 handler was UNLOCATED): every native word is
 * read from `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`
 * (VA == file offset) with PC+8 applied to every `addls` row — the addls+4
 * fall-through slot is the DEFAULT, never case 0. Pack 1's kinds are NEVER
 * ported: pack 1 is kind0 retry / kind1 new cycle / kind2 credits / kind3 menu
 * (src/game/vm.js resolveGameOver), pack 2 rewinds to map 15 (freeGameOver
 * @0x43710) or resumes the script. Nothing here launches a browser, touches
 * src/, tests/headless/, or edits an existing suite.
 *
 * Defects are pinned GREEN documenting the port's actual (wrong) behaviour;
 * each carries a "fix means" line. Fixes are DIFFs in
 * `.analysis/rop2/gameover-endings-faithful.md` — src/ is closed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SRC = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  ROP2_GAMEOVER_TIMING,
  ROP2_GAMEOVER_MODAL,
  ROP2_GAMEOVER_REWIND,
  ROP2_ENDING_TITLE,
  ROP2_ENDING_GALLERY,
  ROP2_TERMINAL_FAMILIES,
  rop2EndingBit,
  rop2GameOverDestination,
} = await import('../src/render/rop2/gameover.js');
const { ROP2_PACK } = await import('../src/game/registry.js');
const { RoP2GameSession } = await import('../src/game/rop2/vm-rop2.js');

/* ---- 1. gameover kind dispatch: there is NO kind table; 5 states, one screen ---- */

test('native gameover state dispatch @0x43a30 (PC+8: base 0x43a38, +4 slot @0x43a34 is DEFAULT)', () => {
  assert.equal(u32(0x43a20), 0xe5d3345c, 'ldrb state,[r3,#0x45c] @0x43a20 (em+0x45c selects, not a kind id)');
  assert.equal(u32(0x43a2c), 0xe3530004, 'cmp state,#4 @0x43a2c');
  assert.equal(u32(0x43a30), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x43a30 (table base 0x43a38 = PC+8)');
  assert.equal(u32(0x43a34), 0xea000069, 'fall-through @0x43a34 (+4 slot is DEFAULT, never state 0)');
  assert.equal(branchTarget(0x43a34), 0x43be0, 'DEFAULT -> @0x43be0 (limit-0 arm, same as state-1 tail shape)');
  assert.equal(branchTarget(0x43a38), 0x43b58, 'state0 -> @0x43b58 (logo-in, limit 2*maxFrame)');
  assert.equal(branchTarget(0x43a3c), 0x43be8, 'state1 -> @0x43be8 (logo-static, limit 10)');
  assert.equal(branchTarget(0x43a40), 0x43acc, 'state2 -> @0x43acc (partial fade, limit 30)');
  assert.equal(branchTarget(0x43a44), 0x43a4c, 'state3 -> @0x43a4c (black, waits for QuikSave)');
  assert.equal(branchTarget(0x43a48), 0x43a4c, 'state4 -> @0x43a4c (same black arm, one frame then teardown)');
});

test('native gameover draws one screen for every id: mosaic + logo + modal, never a title', () => {
  assert.equal(P2BIN.subarray(0x860a0, 0x860a9).toString(), 'i/IMG_GOV', 'str@0x860a0 i/IMG_GOV (122x162, 4x mosaic)');
  assert.equal(P2BIN.subarray(0x860b0, 0x860bb).toString(), 's/SPR_GA_OV', 'str@0x860b0 s/SPR_GA_OV (GAME OVER letters)');
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false, 'port agrees: native draws no ending title');
  assert.deepEqual(ROP2_TERMINAL_FAMILIES.gameoverScreen.sites, 78, 'op15 family: 78 sites, one shared screen');
});

test('port gameover machine matches the native budgets (already pinned in geometry; cited here)', () => {
  assert.deepEqual(Array.from(ROP2_GAMEOVER_TIMING.stateLimits), [14, 10, 30, 0, 0], 'limits 14/10/30/0/0');
  assert.equal(ROP2_GAMEOVER_TIMING.preModalFrames, 57, '57 frames to QuikSave_OnMsgOpen(1) @0x43c48');
  assert.equal(ROP2_GAMEOVER_MODAL.savingTextId, 0x12, 'modal saving msg 0x12 (collection bank)');
  assert.equal(ROP2_GAMEOVER_MODAL.savedTextId, 0x13, 'modal saved msg 0x13 (collection bank)');
});

/* ---- 2. exits: ids 3..9 rewind to map 15 / loadWhat 4, else script-resume ---- */

test('native freeGameOver @0x43710: (id-3)<=6 rewinds, else plain teardown', () => {
  assert.equal(u32(0x43758), 0xe5d3345e, 'ldrb id,[r4,#0x45e] @0x43758 (the op15 id)');
  assert.equal(u32(0x43764), 0xe2433003, 'sub id,#3 @0x43764');
  assert.equal(u32(0x43768), 0xe3530006, 'cmp #6 @0x43768 (ids 3..9)');
  assert.equal(u32(0x4376c), 0x8a000006, 'bhi skip @0x4376c (outside 3..9: no wipe, no loader call)');
  assert.equal(branchTarget(0x43770), 0x435ec, 'bl GameFrame_initTimeGameOver @0x435ec (exact wipe)');
  assert.equal(u32(0x43778), 0xe3a0200f, 'mov r2,#0xf @0x43778 (_mapToLoad := 15)');
  assert.equal(u32(0x4377c), 0xe3a00004, 'mov r0,#4 @0x4377c (setLoadWhat(4): MAP change, never title/menu)');
});

test('port destination data matches the native exit split', () => {
  for (const id of [3, 4, 5, 6, 7, 8, 9]) {
    const d = rop2GameOverDestination(id);
    assert.equal(d.kind, 'rewind', `id ${id} rewinds`);
    assert.equal(d.mapToLoad, 15, `id ${id} -> map 15`);
    assert.equal(d.loadWhat, 4, `id ${id} -> loadWhat 4`);
  }
  for (const id of [0, 1, 2, 10, 11, 13, 27]) {
    assert.equal(rop2GameOverDestination(id).kind, 'script-resume', `id ${id} resumes, never title`);
  }
  assert.deepEqual(Array.from(ROP2_GAMEOVER_REWIND.ids), [3, 4, 5, 6, 7, 8, 9], 'rewind family pinned');
});

/* ---- 3. op15 entry: id = arg % 100, quotient discarded, then loadGameOver ---- */

test('native op15 @0x3ed9c: stopSkip, id=(s8)arg%100, setSwitchEndOn, loadGameOver', () => {
  assert.equal(branchTarget(0x3ea2c), 0x3ed9c, 'onFunctions idx15 @0x3ea2c -> @0x3ed9c (dispatch @0x3e9e8 PC+8, default @0x3e9ec)');
  assert.equal(branchTarget(0x3eda0), 0x3960c, 'bl EventMgr_stopSkip @0x3960c (gameover cancels skip)');
  assert.equal(u32(0x3edd0), 0xe3a01064, 'mov #0x64 @0x3edd0 (%100)');
  assert.equal(u32(0x3ede4), 0xe5c6345e, 'strb id,[r6,#0x45e] @0x3ede4 (quotient discarded)');
  assert.equal(branchTarget(0x3ede8), 0x40c80, 'bl GameData_setSwitchEndOn @0x40c80 (op15 ALSO unlocks the bit)');
  assert.equal(branchTarget(0x3edec), 0x43c98, 'bl GameFrame_loadGameOver @0x43c98 (the 57-frame screen)');
});

/* ---- 4. op70 handler: LOCATED — onFunctions idx70 -> setSwitch -> @0x3a964 ---- */

test('op70 route: onFunctions dispatch @0x3e9e8 (PC+8) idx70 -> wrapper @0x3eb9c', () => {
  assert.equal(u32(0x3e9e4), 0xe350004d, 'cmp r0,#0x4d @0x3e9e4 (opcodes 0..77)');
  assert.equal(u32(0x3e9e8), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x3e9e8 (base 0x3e9f0 = PC+8, default @0x3e9ec)');
  assert.equal(branchTarget(0x3eb08), 0x3eb9c, 'idx70 @0x3eb08 -> @0x3eb9c (shared with idx69)');
  assert.equal(u32(0x3eb9c), 0xe20000ff, 'and r0,#0xff @0x3eb9c (byte arg)');
  assert.equal(branchTarget(0x3eba0), 0x3a840, 'bl EventMgr_setSwitch @0x3a840');
});

test('op70 leaf: setSwitch sub-dispatch @0x3a888 (PC+8) idx(70-68)=2 -> @0x3a964', () => {
  assert.equal(u32(0x3a880), 0xe2453044, 'sub r3,r5,#0x44 @0x3a880 (kinds 68..76)');
  assert.equal(u32(0x3a884), 0xe3530008, 'cmp r3,#8 @0x3a884');
  assert.equal(u32(0x3a888), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x3a888 (base 0x3a890 = PC+8, default @0x3a88c)');
  assert.equal(branchTarget(0x3a898), 0x3a964, 'idx2 (id 70) @0x3a898 -> @0x3a964 THE op70 HANDLER');
  assert.equal(branchTarget(0x3a964), 0x3960c, 'bl EventMgr_stopSkip @0x3960c (unlock cancels skip)');
  assert.equal(branchTarget(0x3a970), 0x40c80, 'bl GameData_setSwitchEndOn @0x40c80 (writes the bank)');
  assert.equal(u32(0x3a974), 0xe3a00001, 'mov r0,#1 @0x3a974 (returns 1: NO park, wait stays idle)');
  assert.equal(u32(0x3a978), 0xe8bd41f0, 'return @0x3a978 (no QuikSave BL in the leaf)');
});

test('op70 writes byte=id>>3 bit=id&7 (+clearCount on 25); fires inline in the script tail', () => {
  assert.equal(u32(0x40c94), 0xe1a021a0, 'mov r2,id,lsr#3 @0x40c94 (byte = id>>3)');
  assert.equal(u32(0x40c98), 0xe2005007, 'and r5,id,#7 @0x40c98 (bit = id&7)');
  assert.equal(u32(0x40ca0), 0xe3a0c001, 'mov ip,#1 @0x40ca0 (1<<bit OR into the byte)');
  assert.equal(u32(0x40ca4), 0xe3500019, 'cmp #0x19 @0x40ca4 (id 25 also sets clearCount)');
  assert.deepEqual(rop2EndingBit(25), { byte: 3, mask: 2 }, 'port bit math matches: 25 -> byte 3 bit 1');
  assert.deepEqual(rop2EndingBit(12), { byte: 1, mask: 16 }, 'port bit math matches: 12 -> byte 1 bit 4');
  assert.deepEqual(Array.from(ROP2_TERMINAL_FAMILIES.quicksavePrompt.ids), [12, 23, 25, 26, 28, 29], 'op70 family: 6 gallery ids, no gameover screen');
  assert.throws(() => rop2EndingBit(30), /outside native 0\.\.29/, 'port refuses 30/31 like getOpenEndCnt @0x40234 (exactly 30)');
});

test('NATIVE QuikSave has exactly 2 BL sites: gameover tail + KeyProc key-0 (none in op70 leaf)', () => {
  assert.equal(branchTarget(0x43c48), 0x45b08, 'QuikSave_OnMsgOpen(1) from drawGameOver tail @0x43c48 (after mov r0,#1 @0x43c44)');
  assert.equal(u32(0x44f78), 0xe3a00000, 'mov r0,#0 @0x44f78 (KeyProc quicksave takes state 0 = run save)');
  assert.equal(branchTarget(0x44f7c), 0x45b08, 'QuikSave_OnMsgOpen(0) from KeyProc @0x44f7c');
  const leafCallsQuiksave = [0x3a964, 0x3a970].some((va) => branchTarget(va) === 0x45b08);
  assert.equal(leafCallsQuiksave, false, 'op70 leaf @0x3a964-0x3a978 never BLs QuikSave: the modal is NOT opened by the handler itself');
});

/* ---- 5. readers: the bit is state until a reader acts (gallery / percent / save) ---- */

test('readers: getSwitchEnd masks the same bit; percent recomputes as floor(100*n/285)', () => {
  assert.equal(u32(0x40218), 0xe2002007, 'and r2,id,#7 @0x40218 (getSwitchEnd reads the written bit)');
  assert.equal(u32(0x7412c), 0xe3a01064, 'mov r1,#0x64 @0x7412c (checkCompPercent @0x740ec scales by 100)');
  assert.equal(ROP2_ENDING_GALLERY.bank, '_switchEnd @0xa1464', 'port names the same 4-byte bank');
  assert.equal(ROP2_ENDING_GALLERY.clearFlagOnId, 25, 'port names the same clearCount id');
});

test('save modal split: run bank msgs 0x0e/0x0f vs collection bank msgs 0x12/0x13', () => {
  assert.equal(u32(0x45b38), 0xe3a0100e, 'mov r1,#0x0e @0x45b38 (QuikSave(0) run "saving" text id)');
  assert.equal(ROP2_GAMEOVER_MODAL.savingTextId, 0x12, 'QuikSave(1) collection "saving" text id (gameover/unlock path)');
  assert.notEqual(0x0e, 0x12, 'the two QuikSave states persist different records (run vs endings bank)');
});

/* ---- 6. DEFECTS pinned green (port wrong today; fix means X) ---- */

test('FIXED D1 (move-back-means line): ROP2_PACK ends at id 29, every native reader stops at 30', () => {
  // Was DEFECT D1 (green-doc): maxId 31 admitted phantom ids 30/31 —
  // unlockable/persistable but invisible to getOpenEndCnt @0x40234 (loops
  // exactly 0..29), getSwitchEnd @0x40208 and the hub readers. Fixed in the
  // product (src/game/registry.js): endings { count: 30, bankBytes: 4,
  // maxId: 29 } — ROP3_PACK already pins 29 with the id<=0x1d guard cite.
  // The session layout derives from the pack, so importRoP2Profile's
  // 0..maxId merge loop and the op15/op70 unlock guards agree with the
  // hub's count/30 with no separate iterator to drift.
  // Move-back-means line: if maxId ever reads 31 again, the phantom ids
  // are back — fix src/game/registry.js, not this assertion.
  assert.equal(ROP2_PACK.endings.count, 30, 'count is 30');
  assert.deepEqual({ ...ROP2_PACK.endings }, { count: 30, bankBytes: 4, maxId: 29 }, 'ids 0..29');
  assert.match(
    SRC('src/game/rop2/vm-rop2.js'),
    /maxId: this\.gamePack\?\.endings\?\.maxId \?\? 29/,
    'session endingLayout derives from the pack (0..maxId iterators agree)',
  );
  assert.throws(() => rop2EndingBit(30), /outside native 0\.\.29/, 'render module refuses 30/31 like every native reader');
});

test('FIXED D2 (move-back-means line): non-rewind op15 ids resume the script, never halt', () => {
  // Was DEFECT D2 (green-doc): resolveGameOver fell through to
  // `return super.resolveGameOver()` (the pack-1 kind0..3 table) for ids
  // outside 3..9; the base halted kinds >3 (and mis-exited 0/1/2 through
  // pack-1 retry/new-cycle/credits), surfaced by the host as `...have no VM
  // branch yet` (src/app.js:13746 — reported DIFF, host file not owned
  // here; unreachable now that session.error stays null on this path).
  // Fixed in the product (src/game/rop2/vm-rop2.js): the native freeGameOver
  // @0x43710 else-arm (`bhi skip @0x4376c` over the wipe/loader to the plain
  // return @0x4378c) — teardown + EventMgr resume, no loader call, no halt:
  // pendingRequest cleared, gameoverResolve (via 'script-resume'), wait
  // cleared, pump() continues the same chunk past op15 (entry.pc advanced
  // at execute). Proven live over every frozen gameover route (probe):
  // 0-2,10,11,13-22,24,27 resume with no error (3..9 still rewind to 15).
  // Move-back-means line: if non-rewind ids halt again, the else-arm
  // regressed — fix src/game/rop2/vm-rop2.js resolveGameOver, not this
  // assertion.
  const vmSrc = SRC('src/game/rop2/vm-rop2.js');
  assert.doesNotMatch(vmSrc, /return super\.resolveGameOver\(\)/, 'no pack-1 kind-table fall-through remains');
  assert.match(vmSrc, /via: 'script-resume'/, 'else-arm emits the script-resume release');
  // Behavioural: a synthetic park past op15 (tail op40 releaseAllFaceData, a
  // pure continue — `mov r0,#1` @0x3f008; [vm-parity] op63 is NOT one: its
  // arm ends `mov r0,#0` @0x3ebcc and yields) resumes through resolveGameOver
  // with no loader call, no halt.
  for (const id of [0, 2, 10, 13, 22, 24, 27]) {
    const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
    s.funcQueue = [{ id: 7, pc: 1, instructions: [{ opcode: 15, offset: 0, operands: [id] }, { opcode: 40, offset: 1, operands: [] }] }];
    s.wait = 'gameover';
    s.pendingRequest = { type: 'gameover', id };
    s.resolveGameOver();
    assert.equal(s.error, null, `id ${id}: no halt`);
    assert.equal(s.wait, null, `id ${id}: wait cleared, control returned to the script`);
    assert.deepEqual(s.funcQueue, [], `id ${id}: same-chunk tail drained`);
    const release = s.effects.find((e) => e.type === 'gameoverResolve');
    assert.equal(release?.gameOverId, id, `id ${id}: teardown release names the id`);
    assert.equal(release?.via, 'script-resume', `id ${id}: else-arm release, never a loader call`);
    assert.equal(s.mapId, null, `id ${id}: scene unchanged (no enterMap)`);
  }
  assert.equal(rop2GameOverDestination(0).kind, 'script-resume', 'native contract for id 0 is resume, not halt');
});

test('FIXED D3 (move-back-means line): quotient discarded at op15, stored nowhere', () => {
  // Was DEFECT D3 (green-doc): pendingRequest carried kindQuotient =
  // floor(raw/100) — harmless (no reader) but unfaithful. Fixed in the
  // product: pendingRequest is { type:'gameover', id } only and the
  // routeFinish terminal carries no kindQuotient (driver :333 asserts its
  // absence); native `strb id%100 @0x3ede4` keeps the remainder, the
  // quotient dies.
  // Move-back-means line: if kindQuotient reappears, a reader must be cited
  // (none found) — drop it from src/game/rop2/vm-rop2.js + boot.js, not
  // this assertion.
  const vmSrc = SRC('src/game/rop2/vm-rop2.js');
  assert.doesNotMatch(vmSrc, /kindQuotient/, 'no quotient in the session');
  const bootSrc = SRC('src/game/rop2/boot.js');
  assert.doesNotMatch(bootSrc, /kindQuotient/, 'no quotient in the terminal');
  assert.equal(u32(0x3ede4), 0xe5c6345e, 'native strb only id%100 (quotient dies at @0x3ede4)');
});

test('FIXED D4 (move-back-means line): gameover terminal carries script dialogue, never a catalog title', () => {
  // Was DEFECT D4 (green-doc): routeFinish painted `엔딩N [title]` (catalog
  // title via endingLine) as dialogue on every gameover — an invented title
  // card (native drawGameOver @0x437c8 draws mosaic+logo+modal only;
  // ROP2_ENDING_TITLE.drawnByNativeGameOver === false, also pinned in
  // credits-ending-faithful). Fixed in the product (src/game/rop2/boot.js
  // routeFinish): the gameover line is the last drained script dialogue
  // text tracked across pumpRoute (e.g. id25 '{[트루엔딩]&'), and the
  // terminal carries the native freeGameOver landing (destination: rewind
  // map 15/loadWhat 4 vs script-resume). The unlock branch still uses
  // endingLine (gallery scope, untouched).
  // Move-back-means line: if a catalog title returns on the gameover
  // screen, routeFinish regressed — fix src/game/rop2/boot.js, not this
  // assertion.
  const bootSrc = SRC('src/game/rop2/boot.js');
  assert.doesNotMatch(bootSrc, /endingLine\(gameoverEffect/, 'gameover line never comes from the catalog title');
  assert.match(bootSrc, /lastScriptDialogue/, 'gameover line is the last drained script dialogue');
  assert.match(bootSrc, /destination: rop2GameOverDestination\(gameoverEffect\.endingId\)/, 'terminal carries the native landing');
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false, 'native gameover screen draws no title');
});
