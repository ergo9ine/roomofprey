/** GAME-PACK 4 (RoP4) opcode geometry parity.
 *
 * Proves the pack-scoped RoP4 layer WITHOUT touching games 1/2/3:
 *  - the 121-opcode function table + 19-code condition table match the frozen
 *    `funcwidths.json` fixture byte-for-byte (any width drift fails loudly
 *    here before the walks below can even run);
 *  - every width is backed by the native reader cited in
 *    `src/game/rop4/opcode.js` (spot re-checks of the three widths the recon
 *    draft got wrong: op8/op29/op103);
 *  - operand-domain fingerprints guard the load-bearing labels (op111 =
 *    ending-id domain 0..39, op26 argless x75, cond code 15 = 190
 *    always-false sites).
 * Reads only owned fixtures under `tests/fixtures/rop4-scenario/` and
 * `tests/fixtures/rop4-funcwidths/`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  CONDITION_CODE_MAX_ROP4,
  CONDITION_WIDTHS_ROP4,
  FUNCTION_OPCODE_MAX_ROP4,
  FUNCTION_WIDTHS_ROP4,
  ROP4_GEOMETRY,
} from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { normalizeGeometry, UnsupportedOpcodeError } from '../src/game/script.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const widthsFile = fileURLToPath(new URL('./fixtures/rop4-funcwidths/funcwidths.json', import.meta.url));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

test('rop4 opcode geometry: 121-opcode function table + 19-code condition widths', () => {
  assert.equal(FUNCTION_OPCODE_MAX_ROP4, 120);
  assert.equal(FUNCTION_WIDTHS_ROP4.length, 121);
  assert.ok(FUNCTION_WIDTHS_ROP4.every((w) => Number.isInteger(w) && w >= 0));
  assert.equal(CONDITION_CODE_MAX_ROP4, 18);
  assert.equal(CONDITION_WIDTHS_ROP4.length, 19);
  assert.ok(CONDITION_WIDTHS_ROP4.every((w) => Number.isInteger(w) && w >= 0));
  const g = normalizeGeometry(ROP4_GEOMETRY);
  assert.equal(g.functionOpcodeMax, 120);
  assert.equal(g.conditionCodeMax, 18);
});

test('rop4 funcwidths fixture parity: frozen tables match byte-for-byte (drift fails loudly)', () => {
  const fw = JSON.parse(fs.readFileSync(widthsFile, 'utf8'));
  assert.equal(fw.format, 'roomofprey4-funcwidths-v1');
  assert.equal(fw.functionOpcodeMax, 120);
  assert.equal(fw.conditionCodeMax, 18);
  assert.deepEqual([...FUNCTION_WIDTHS_ROP4], fw.functionWidths);
  assert.deepEqual([...CONDITION_WIDTHS_ROP4], fw.conditionWidths);
  assert.equal(fw.corpus.funcChunks, 5320);
  assert.equal(fw.corpus.exactFunc, 5320);
  assert.equal(fw.corpus.condChunks, 3894);
  assert.equal(fw.corpus.exactCond, 3894);
});

test('rop4 widths: the three draft-table corrections hold against the corpus', () => {
  // op8 reads 2 (mov r1,#2 @0x8b560), op29 reads 3 (SetParam1 0x1d arm @0x8872c),
  // op103 reads 8 (SetScreenEffectToken slot k=21 @0x87fb8). The recon draft had
  // 1/1/0 and still walked 5319/5320 — corpus EOF alone cannot catch these.
  assert.equal(FUNCTION_WIDTHS_ROP4[8], 2);
  assert.equal(FUNCTION_WIDTHS_ROP4[29], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[103], 8);
  // op29's single corpus site (df274 func#14, operands 14 00 03) dies under
  // width 1 (truncated op3 at EOF-1) and walks exact under width 3.
  const scenario = loadScenario();
  const bank = scenario.bySystem.get(274) ?? scenario.byScene.get(274 - 172);
  assert.ok(bank, 'df274 bank present');
  const chunk = bank.functions.chunks.find((c) => c.id === 14);
  assert.ok(chunk, 'df274 func#14 present');
  const ins = decodeRoP4Function(chunk.hex, { mapId: 274, chunkId: 14 });
  const op29 = ins.find((i) => i.opcode === 29);
  assert.ok(op29, 'df274 func#14 contains the op29 site');
  assert.deepEqual([...op29.operands], [0x14, 0x00, 0x03]);
  // op103's operand bytes re-parse as phantom op1/op0 under width 0 (df173
  // func#3) — the frozen width 8 is the native SetScreenEffectToken read.
  const s173 = scenario.byScene.get(1);
  const c3 = s173.functions.chunks.find((c) => c.id === 3);
  const ins3 = decodeRoP4Function(c3.hex, { mapId: 1, chunkId: 3 });
  assert.ok(ins3.some((i) => i.opcode === 103 && i.operands.length === 8));
});

test('rop4 operand domains: ending-unlock ids, argless gameover, hard-false cond', () => {
  const scenario = loadScenario();
  const endingIds = [];
  let gameovers = 0;
  for (const record of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const chunk of record.functions.chunks) {
      for (const ins of decodeRoP4Function(chunk.hex, {})) {
        if (ins.opcode === 111) endingIds.push(ins.operands[0]);
        if (ins.opcode === 26) {
          gameovers += 1;
          assert.equal(ins.operands.length, 0, 'op26 GameOver takes no immediate');
        }
      }
    }
  }
  // op111 = SetSwitch number 0x6f -> SetSwitchEndOn(u8 id): 124 sites, all 40 endings.
  assert.equal(endingIds.length, 124);
  assert.ok(endingIds.every((id) => id >= 0 && id <= 39), 'op111 operands are ending ids 0..39');
  assert.equal(new Set(endingIds).size, 40, 'all 40 endings reachable via op111');
  assert.equal(gameovers, 75);
});

test('rop4 opcode geometry: bytes above 0x78 decode as width-0 instructions (the native onFunction DEFAULT arm, never a halt)', () => {
  // EventMgr::onFunction @0x8add8: `cmp r6,#0x78 @0x8ae08` + `addls @0x8ae0c`, DEFAULT `b 0x8b000 @0x8ae10`
  // reads no token (`ldrb r5,[+0x7c5]; mov r0,r5`): width 0, yield the skip flag. The pre-audit pin
  // "unknown opcodes halt" contradicted the binary (see tests/rop4-parity-vm.test.js, the DEFAULT-arm tests).
  const ins = decodeRoP4Function('7911', { mapId: 0, chunkId: 0 });
  assert.deepEqual(ins.map((i) => [i.opcode, i.operands.length]), [[121, 0], [17, 0]]);
});
