/** Pack-1 slate (minigame ID 3) success verdict vs the NATIVE.
 *
 * VERDICT: NATIVE CANNOT SUCCEED EITHER. The native slate has no win
 * condition: its whole interaction loop is bounded moves + layer select +
 * cancel/return, and no reachable path opens success popup 2 while
 * gameIdx==3. So bit 107 (SUC[3]) is a dead entry in the uniform 7-entry
 * table: the slate UI can never reach it, which is what keeps real play
 * unchanged. The port's flag table now carries the native 107 at [3] and the
 * VM completion arm is uniform (no id-3 special case); the slate logic still
 * has no success path, so player experience: nothing - the slate is a clue
 * viewer, not a puzzle.
 *
 * Native paths (libroomofprey1.arm32), PC+8 applied to every addls table
 * (branch in addls+4 slot is DEFAULT, case 0 starts at addls+8):
 * - ExitMiniGame @0x54234: r0==0 skips (beq @0x54244); else indexed
 *   ldrb r0,[r2,r3] @0x54260 (SUC table) then bl setSwitchEvent @0x3b884.
 *   Sole indexed writer of bit 107 (gameIdx==3, r0!=0).
 * - Success exit @0x54454 (mov r0,#1; B Exit) is reached ONLY from the
 *   result-popup confirm block @0x54360, which requires popup byte<<24 ==
 *   0x2000000, i.e. popup==2. Any gameIdx with popup 2 + confirm writes
 *   SUC[gameIdx]; popup 3 writes nothing.
 * - Main KeyProc dispatch @0x5433c (case3 -> ID3 table @0x54464).
 * - ID3 table @0x5446c: 73 keys (-16..56); only 12 non-default arms -
 *   cancel (key -16 -> Exit r0=0, no write), 4 direction moves + 4 touch
 *   move aliases (bounded step 1 / held step 3, never a popup), 3 layer
 *   selects (0/1/2, no popup). Post-action check @0x54430 explicitly skips
 *   gameIdx==3 (beq loop-back, no win check; gameIdx==1 gets the heat check).
 * - Popup setter @0x53860 stores r0 at MiniGame byte #0xc. Its r0=2
 *   (success) callers are @0x53ed0 (steam per-frame process, gated
 *   gameIdx==1 at @0x53cbc) and @0x54ccc (entries: ID0/lock win check and
 *   ID2 solved check; the ID3 table targets neither).
 * - No fixed writer of 107 anywhere: no mov r0/r1,#107 word in the binary;
 *   other setSwitchEvent callers use fixed ids (110 set; clears 70..97,
 *   112, 128, 124..127). Data-driven op55/59: 386 op55 sites in the corpus,
 *   zero with event id 107; op59 writes under-state bits, not switch events.
 *
 * Owns: this file + tests/fixtures/rop1-slate-success/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, src/, public/assets/.
 * No image is ever opened: instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { GameSession } from '../src/game/vm.js';
import { MINIGAME_SUCCESS_FLAGS } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { FUNCTION_WIDTHS } from '../src/game/script.js';
import { createMiniGame } from '../src/minigames/session.js';
import { POPUP_SUCCESS } from '../src/minigames/constants.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-slate-success', 'slate.json'), 'utf8'));

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(addrs, label) {
  for (const addr of addrs) {
    assert.equal(w(addr), parseInt(FIX.words[addr], 16), `p1 ${addr} [${label}]`);
  }
}

/* ---------------- SUC table: 107 really is at [3] ---------------- */
test('rop1 slate: native SUC table @0x6e6a4 holds 107 at [3]', () => {
  assert.deepEqual([...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)], FIX.sucTable.bytes);
});

/* ---------------- ExitMiniGame: success-only indexed write ---------------- */
test('rop1 slate: ExitMiniGame writes SUC[gameIdx] on success only (words)', () => {
  checkWords(['0x5423c', '0x54244', '0x54260', '0x54264'], 'exit');
  assert.equal(branchTarget(0x54264), 0x3b884, 'bl @0x54264 -> setSwitchEvent');
  // r0==0 (failure/return/cancel) skips the table write entirely.
  assert.equal(branchTarget(0x54244), 0x54268, 'beq @0x54244 skips the write');
});

/* ---------------- success gate: popup==2 + confirm ---------------- */
test('rop1 slate: success exit needs popup==2; r0=1 path is popup-driven, not id-driven (words)', () => {
  // Popup byte #0xc, shifted: r1 = popup<<24; cmp against 0x2000000 means popup==2.
  checkWords(['0x542e4', '0x542e8', '0x54360', '0x5436c', '0x54370', '0x54374', '0x54454'], 'gate');
  assert.equal(branchTarget(0x54370), 0x54454, 'only beq @0x54370 reaches mov r0,#1');
  assert.equal(branchTarget(0x54460), 0x54234, 'B @0x54460 -> ExitMiniGame(1)');
  assert.equal(branchTarget(0x54380), 0x54234, 'B @0x54380 -> ExitMiniGame(0)');
});

/* ---------------- main dispatch: PC+8, case3 is the slate table ---------------- */
test('rop1 slate: KeyProc dispatch @0x5433c routes gameIdx 3 to @0x54464 (words)', () => {
  checkWords(['0x5433c', '0x54340', '0x54344', '0x54348', '0x5434c', '0x54350', '0x54354', '0x54358', '0x5435c'], 'dispatch');
  // PC+8: addls @0x5433c reads PC as 0x54344, so 0x54340 is DEFAULT, case 0 starts 0x54344.
  assert.equal(branchTarget(0x54340), 0x54430, 'DEFAULT (gameIdx>6) -> post-action check');
  const want = FIX.mainDispatch.cases;
  for (const [idx, target] of Object.entries(want)) {
    assert.equal(branchTarget(0x54344 + Number(idx) * 4), parseInt(target, 16), `case ${idx}`);
  }
  assert.equal(branchTarget(0x54350), 0x54464, 'case 3 = slate table');
});

/* ---------------- ID3 table: exhaustive decode, 12 live arms ---------------- */
test('rop1 slate: ID3 table @0x5446c is moves + layer-select + cancel only (words)', () => {
  checkWords(['0x54464', '0x5446c', '0x54470'], 'id3head');
  assert.equal(branchTarget(0x54470), 0x54b9c, 'addls+4 slot is DEFAULT (loop-back)');
  // Decode all 73 B-targets in-test; the non-default set must equal the fixture exactly.
  const base = 0x54474;
  const live = {};
  for (let idx = 0; idx < 73; idx += 1) {
    const at = base + idx * 4;
    const t = branchTarget(at);
    if (t !== 0x54b9c) live[String(idx)] = `0x${t.toString(16)}`;
  }
  assert.deepEqual(live, FIX.nonDefault, 'exhaustive ID3 arms: no hidden success/failure arm');
  checkWords(
    ['0x54474', '0x544a4', '0x544a8', '0x544ac', '0x544b0', '0x54540', '0x5455c', '0x54574', '0x5457c', '0x54584', '0x5458c', '0x54594'],
    'id3arms',
  );
  // Cancel arm exits with r0=0: writes nothing (matches port onExit 'return').
  checkWords(['0x54c20'], 'cancel');
  assert.equal(branchTarget(0x54c24), 0x54234, 'BL @0x54c24 -> ExitMiniGame(0)');
  // Post-action check skips gameIdx==3: loop-back, no win check (gameIdx==1 gets heat).
  checkWords(['0x54430', '0x54434', '0x54438', '0x5443c'], 'postcheck');
  assert.equal(branchTarget(0x54434), 0x54b9c, 'gameIdx==3 -> loop, nothing checked');
  assert.equal(branchTarget(0x5443c), 0x54c68, 'gameIdx==1 -> heat check');
});

/* ---------------- popup setter + success openers are gameIdx-gated ---------------- */
test('rop1 slate: success popup openers cannot run with gameIdx==3 (words)', () => {
  // @0x53860 stores r0 at MiniGame byte #0xc (2 = success, 3 = failure).
  checkWords(['0x538a8', '0x538b4'], 'popupstore');
  // r0=2 callers: steam frame process and the shared win-check block.
  checkWords(['0x53ecc', '0x53ed0', '0x54cc8', '0x54ccc', '0x54ca4', '0x54ca8', '0x54cac', '0x54cb0', '0x54cb4', '0x54b70', '0x54b78', '0x54b7c', '0x54b80'], 'openers');
  assert.equal(branchTarget(0x53ed0), 0x53860, 'steam success -> popup setter');
  assert.equal(branchTarget(0x54ccc), 0x53860, 'win-check success -> popup setter');
  // Steam process gate: r5 = ldrsb gameIdx; gameIdx!=1 returns without touching popups.
  checkWords(['0x53c28', '0x53c2c', '0x53c30', '0x53cbc', '0x53cc0'], 'steamgate');
  // Win-check entries come only from the ID0/lock block and the ID2 solved check.
  // The ID3 table (proven exhaustive above) targets neither 0x54b70 nor 0x54ca4.
  const id3targets = new Set(Object.values(FIX.nonDefault).map((s) => parseInt(s, 16)));
  assert.ok(!id3targets.has(0x54b70) && !id3targets.has(0x54ca4), 'ID3 reaches no win check');
  // Timeout opens failure (r0=3), never success.
  assert.equal(branchTarget(0x54b80), 0x53860, 'timeout -> popup setter with r0=3');
});

/* ---------------- no other writer of 107 ---------------- */
test('rop1 slate: no fixed instruction word writes event 107; corpus op55 never uses id 107', () => {
  const n = (BIN.length - 4) >> 2;
  let direct = 0;
  for (let i = 0; i < n; i += 1) {
    const word = BIN.readUInt32LE(i * 4);
    if (word === 0xe3a0106b || word === 0xe3a0006b) direct += 1;
  }
  assert.equal(direct, 0, 'no mov r0/r1,#107 in the binary');
  // Other setSwitchEvent callers: fixed ids only (110 set; clears 70..97, 112, 128, 124..127).
  assert.equal(w('0x3d620'), 0xe3a0006e, 'timer path sets bit 110, not 107');
  // Corpus scan: op55 is the data-driven event writer; none of its sites names 107.
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
  const maps = Array.isArray(mapsJson) ? mapsJson : mapsJson.maps;
  let sites = 0;
  const with107 = [];
  for (const m of maps) {
    for (const c of (m?.functions?.chunks ?? [])) {
      if (!c.hex) continue;
      const raw = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < raw.length) {
        const op = raw[i]; i += 1;
        assert.ok(op <= 59, `opcode ${op} in map ${m.id} chunk ${c.id}`);
        const operands = [...raw.subarray(i, i + FUNCTION_WIDTHS[op])]; i += FUNCTION_WIDTHS[op];
        if (op === 55) {
          sites += 1;
          if (operands[0] === 107) with107.push([m.id, c.id, operands]);
        }
      }
    }
  }
  assert.equal(sites, FIX.corpus.op55sites, 'op55 site count');
  assert.deepEqual(with107, [], 'no op55 site writes event 107');
});

/* ---------------- port parity: same interactions, same exit, no verdict ---------------- */
test('rop1 slate port: id 3 offers moves + layer-select + return, and can never succeed', () => {
  // Exhaust the port interaction surface: every layer, every direction incl.
  // hold-step, clamping extremes, confirms at every stage, then cancel.
  for (let layer = 0; layer < 3; layer += 1) {
    const s = createMiniGame(3);
    s.dispatch({ type: 'confirm' }); // instructions -> interaction
    s.dispatch({ type: 'selectLayer', layer });
    for (const direction of ['up', 'down', 'left', 'right']) {
      s.dispatch({ type: 'slateMove', direction });
      s.dispatch({ type: 'slateMove', direction, heldMs: 10000 });
      assert.notEqual(s.snapshot().popup, POPUP_SUCCESS, `no success popup (layer ${layer}, ${direction})`);
    }
    s.dispatch({ type: 'slateMove', dx: 1000000, dy: -1000000 }); // clamped, still playing
    assert.equal(s.snapshot().popup, -1, 'clamped extremes stay in interaction');
    s.dispatch({ type: 'confirm' }); // interaction confirm is a no-op for slate
    assert.equal(s.snapshot().popup, -1, 'confirm never submits the slate');
    s.dispatch({ type: 'exit' });
    assert.equal(s.takeResult().outcome, 'return', 'cancel finishes return, writes nothing');
  }
  // Timeout and failure carry no flag either.
  const t = createMiniGame(3);
  t.dispatch({ type: 'confirm' });
  t.dispatch({ type: 'timeout' });
  assert.equal(t.takeResult().successFlag, null, 'timeout sets no flag (native: bit 110 + GameOver 0)');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'port carries the native SUC[3]=107 (FIXED)');
});

/* ---------------- FIXED: id-3 success no longer throws at the VM seam ---------------- */
test('rop1 slate port: vm.js completes id 3 through the shared writer (no guard)', () => {
  const synthMap = ({ id = 900, conds = ['01'], funcs = ['0e01'] } = {}) => ({
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: conds.map((hex, i) => ({ id: i, hex })) },
    functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
    strings: { entries: [] },
  });
  const session = new GameSession({
    mapsJson: { maps: [synthMap({ conds: ['00', '01'], funcs: ['370501', '1303370601'] })] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900);
  assert.equal(session.inspect(1), true);
  session.tick();
  assert.equal(session.snapshot().wait, 'loader');
  session.tick();
  assert.equal(session.snapshot().pendingRequest.id, 3, 'pending minigame is id 3');
  // FIXED: the explicit id-3 success resolves through the same setSwitchEvent
  // arm as ids 0..6 and latches native bit 107. A move back to a throw here
  // fails this and tests/rop1-minigame3-flag.test.js. Real play is unchanged:
  // the slate UI above never opens success popup 2, so this seam is never
  // reached by the certified route.
  session.resolveMinigame({ id: 3, outcome: 'success' });
  assert.equal(getSwitchEvent(session.game, 107), 1, 'bit 107 latched by the shared writer');
});
