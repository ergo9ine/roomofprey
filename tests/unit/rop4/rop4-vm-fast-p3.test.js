// Consolidated unit suite (15 source files): tests/unit/rop4/rop4-vm-fast-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd, setSwitchEndOn } from '../../../src/platform/classic/profile.js';
import { getGamePack, getPackOrientation, parseGameSelection, resolveGamePackFromSearch, ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, SERIES_GAME_IDS, SERIES_PACKS } from '../../../src/game/registry.js';
import { decodeFunctionChunk, normalizeGeometry, ScriptDecodeError } from '../../../src/platform/classic/script.js';
import { setSwitchEvent } from '../../../src/platform/classic/state.js';
import { condFuncRefs, resolveEvtIdx } from '../../../src/packs/rop4/domain/events.js';
import { classifyKey4, tapAction4, touchPhase4 } from '../../../src/packs/rop4/application/input.js';
import { createLiveInvCells } from '../../../src/packs/rop4/domain/inventory-live-cells.js';
import { selectItem4, useItemSlot4 } from '../../../src/packs/rop4/domain/inventory.js';
import { findOp80Targets } from '../../../src/packs/rop4/domain/map-file.js';
import { BlockPuzzleSession, DoorBlockSession, launchMinigame, MinigameSession, VERDICT_TRIGGER } from '../../../src/packs/rop4/application/minigames/session-runner.js';
import { CONDITION_CODE_MAX_ROP4, CONDITION_WIDTHS_ROP4, FUNCTION_OPCODE_MAX_ROP4, FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../../../src/packs/rop4/domain/opcode.js';
import { clearRoP4Run, diffRoP4Checkpoint, driftLineFor, hasRoP4RunSave, loadRoP4Profile, loadRoP4Run, peekRoP4Run, ROP4_CHECKPOINT_KIND, ROP4_EXCLUDED_LANES, ROP4_PROFILE_FORMAT, ROP4_RUN_FORMAT, ROP4_SAVED_LANES, rop4ProfileKey, rop4RunKey, saveRoP4Profile, saveRoP4Run } from '../../../src/packs/rop4/application/save.js';
import { backgroundAssetName, decodeRoP4Function, loadRoP4Scenario, SCENE_ASSET_BASE_ROP4, sceneAssetName, systemAssetName, walkBankConditions, walkBankFunctions } from '../../../src/packs/rop4/domain/scenario.js';
import { getSwitchChar4, getSwitchCharMirror4, getSwitchSelect4, getSwitchSitu4, ROP4_CHAR_SWITCH_GUARD, ROP4_ENDING_LAYOUT, ROP4_PASSCHAR_CELL_COUNT, setParamValue4, setSwitchChar4, setSwitchCharMirror4, setSwitchKeyword4, setSwitchProfile4, setSwitchSelect4, setSwitchSitu4, setSwitchSituB4 } from '../../../src/packs/rop4/domain/state.js';
import { createTitleFlow, evalScene0Entry } from '../../../src/packs/rop4/application/title-flow.js';
import { ROP4_FUNCTION_ROUTES, ROP4_SELECT_SWITCH_GUARD, RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { layoutRoP4Dialogue, layoutRoP4Select, resolveRoP4SelectSlot, ROP4_DIALOGUE_UNKNOWN, ROP4_SELECT_BARS, ROP4_SELECT_GEOMETRY, rop4SelectOrigin } from '../../../src/packs/rop4/presentation/render/dialogue.js';
import { applyUnlock, createUnlockState, creditsReachable, isDeathEnding, isGalleryEnding, ROP4_CREDITS_PAIRED_ID, ROP4_ENDING_COUNT, RoP4EndingScreen } from '../../../src/packs/rop4/presentation/render/ending-screen.js';
import { describeRoP4ItemPopupDraw, describeRoP4ItemPopupIcon, layoutRoP4ItemPopup, paintRoP4ItemPopup, paintRoP4ItemPopupIcon, popupDrawsIcon, popupIconPlacement, popupKind3Geometry, popupTextOrigin, resolvePopupIconPixels, resolveRoP4PopupStruct, ROP4_ITEMPOPUP_ICON } from '../../helpers/rop4-itempopup.js';
import { compositePopupIcon, countRop4PaintedPixels, displayHalves } from '../../../src/packs/rop4/presentation/render/layout-helpers.js';
import { parseRoP4Markup } from '../../../src/packs/rop4/presentation/render/markup.js';
import { buildRoP4RoomDrawList } from '../../../src/packs/rop4/presentation/render/scene.js';
import { drainSession, freshReplaySession, loadReplayScenario, REPLAY_STALL_LIMIT, replayEnding } from '../../fixtures/rop4-routes/_replay.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-opcode.test.js ---
await __suiteDescribe("rop4-opcode", async () => {
/** GAME-PACK 4 (RoP4) opcode geometry parity.
 *
 * Proves the pack-scoped RoP4 layer WITHOUT touching games 1/2/3:
 *  - the 121-opcode function table + 19-code condition table match the frozen
 *    `funcwidths.json` fixture byte-for-byte (any width drift fails loudly
 *    here before the walks below can even run);
 *  - every width is backed by the native reader cited in
 *    `src/packs/rop4/domain/opcode.js` (spot re-checks of the three widths the recon
 *    draft got wrong: op8/op29/op103);
 *  - operand-domain fingerprints guard the load-bearing labels (op111 =
 *    ending-id domain 0..39, op26 argless x75, cond code 15 = 190
 *    always-false sites).
 * Reads only owned fixtures under `tests/fixtures/rop4-scenario/` and
 * `tests/fixtures/rop4-funcwidths/`.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const widthsFile = fileURLToPath(new URL('./fixtures/rop4-funcwidths/funcwidths.json', __TESTS_URL));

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
});

// --- tests/rop4-params.test.js ---
await __suiteDescribe("rop4-params", async () => {
/** RoP4 cond-8 param-bank producer sweep (RoP4 job).
 *
 * Question: 141 script sites read s8 cells [g90+op0+0x2FA] (cond 8
 * `checkParamValue @0x8bd18` tail `b @0x909a4`) and no script op writes the
 * cells they read. This test pins the full-extent writer census re-decoded
 * from `libroomofprey4.arm32` for this port (fixture
 * `tests/fixtures/rop4-params/writers.json`):
 *  - the ONLY indexed writer is GameData::SetParamValue @0x92ef8 (clamp
 *    -10..10, param[0] > 9 tails to @0x92a48(0xC,1)), and it has no in-guest
 *    caller (no BL/B anywhere; address only in dynsym-ish slots);
 *  - the ONLY script-op writer is op60/battleStart @0x8b3c0 -> @0x83320 ->
 *    strb @0x833a0, which writes cell 0 only (5 corpus sites, values
 *    {4,5,8}) — while no cond-8 corpus site reads cell 0 (op0 {1,3,6..9});
 *  - the minigame/QTE/timer verdict paths (@0x8986c/@0x89880/@0x8ad98/
 *    @0x91edc/@0x91fd4/@0x92314) all tail into @0x88eb8 with r1=-1 and store
 *    NOTHING to the bank (minigame hypothesis refuted);
 *  - the remaining writers are save/load 15-byte restores (record+0x13B1),
 *    init zero-resets, and one unreachable param[0] count-up helper.
 * Finding: the producer is the SAVE FILE (persistent progress state,
 * record+0x13B1, 15 cells via memcpy @0x36378). The routes need a save to
 * exist. Bonus neighbours pinned with the zero-corpus caveat: @0x91c44
 * (cond 12 timer contract) and EventMgr+0xC0 (cond 13 latch @0x88ebc,
 * drains @0x8bfd8/@0x8c4b4).
 * Unlock: all 132 reachable sites are armable via save (max threshold 10
 * <= clamp 10) but 0 new scenes / 0 new endings (every true-arm target
 * halts on unimplemented function ops first).
 */


const writersFile = fileURLToPath(new URL('./fixtures/rop4-params/writers.json', __TESTS_URL));
const sitesFile = fileURLToPath(new URL('./fixtures/rop4-conds/cond-sites.json', __TESTS_URL));
const casesFile = fileURLToPath(new URL('./fixtures/rop4-conds/native-cases.json', __TESTS_URL));
const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));

const W = JSON.parse(fs.readFileSync(writersFile, 'utf8'));
const sites = JSON.parse(fs.readFileSync(sitesFile, 'utf8')).sites;
const nativeCases = JSON.parse(fs.readFileSync(casesFile, 'utf8')).cases;

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}
const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

function op60Sites(scenario) {
  const hits = [];
  for (const u of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const ch of (u.functions?.chunks ?? [])) {
      let ins;
      try { ins = decodeFunctionChunk(H(ch.hex), {}, ROP4_GEOMETRY); } catch { continue; }
      for (const i of ins) {
        if (i.opcode === 60) hits.push({ map: u.id ?? u.assetId, chunk: ch.id, ops: Array.from(i.operands) });
      }
    }
  }
  return hits;
}

test('rop4 params writer census: 14 addresses, each with kind + finding', () => {
  assert.equal(W.writers.length, 14);
  const addrs = W.writers.map((w) => w.addr);
  assert.deepEqual([...new Set(addrs)].sort(), [...addrs].sort());
  for (const w of W.writers) {
    assert.match(w.addr, /^0x[0-9a-f]+$/);
    assert.ok(w.kind && w.what, `writer ${w.addr} needs kind+what`);
  }
  // The three writer classes the sweep must contain.
  assert.ok(addrs.includes('0x833a0'), 'script-op writer present');
  assert.ok(addrs.includes('0x92f34'), 'indexed writer present');
  assert.ok(addrs.includes('0x8d7d4'), 'save-restore writer present');
});

test('rop4 params exclusions: same numerals, different structs, with reasons', () => {
  assert.ok(W.excluded.length >= 4);
  for (const e of W.excluded) assert.ok(e.addr && e.reason, `exclusion ${e.addr} needs a reason`);
  const minigame = W.excluded.find((e) => e.addr === '0xae178');
  assert.ok(minigame && /MiniGame/.test(minigame.reason), 'minigame-this exclusion names its base');
});

test('rop4 params op60: 5 width-5 sites write cell 0 only', () => {
  const hits = op60Sites(loadScenario());
  assert.equal(hits.length, 5);
  for (const h of hits) {
    assert.equal(h.ops.length, 5, `op60 width 5 at map ${h.map} chunk ${h.chunk}`);
    for (const b of h.ops) assert.ok(b >= 0 && b <= 255, 'operand byte range');
  }
  // Values stored to param[0] by the corpus (5th operand byte).
  assert.deepEqual(hits.map((h) => h.ops[4]).sort((a, b) => a - b), [4, 5, 8, 8, 8]);
});

test('rop4 params producer gap: corpus reads cells 1..9, script writes cell 0', () => {
  const c8 = sites.filter((s) => s.code === 8);
  assert.equal(c8.length, 141);
  const cells = [...new Set(c8.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.deepEqual(cells, [1, 3, 6, 7, 8, 9]);
  assert.ok(!cells.includes(0), 'no corpus site reads the one cell a script op writes');
  assert.equal(W.producer.sitsOnTriggerPath, false);
  assert.match(W.producer.decision, /^SAVE FILE/);
});

test('rop4 params armability: max threshold 10 fits the -10..10 clamp', () => {
  const c8 = sites.filter((s) => s.code === 8);
  const tmax = Math.max(...c8.map((s) => s.ops[1]));
  const tmin = Math.min(...c8.map((s) => s.ops[1]));
  assert.equal(tmax, W.cond8Corpus.thresholdMax);
  assert.equal(tmin, W.cond8Corpus.thresholdMin);
  assert.ok(tmax <= 10 && tmin >= 1, 'every reachable site can take the true arm via a save-seeded cell');
  assert.equal(c8.filter((s) => s.reachable).length, 132);
});

test('rop4 params unlock: 132 armable, 0 new scenes, 0 new endings', () => {
  assert.equal(W.unlock.newScenes, 0);
  assert.equal(W.unlock.newEndings, 0);
  // No cond-8 site lives on hub-163: the hub lock is cond-7/event territory.
  assert.equal(sites.filter((s) => s.code === 8 && s.id === 163).length, 0);
  // Exact blocker sets under the merged 89-op run set (live VM routes).
  // F3/F4-F9/F70 drain; F2/F67/F68 drain since greedy2 landed the op114/
  // op47/op113/op15 writers; F66
  // drains to its op26 gameover park (host-resolvable through the mapped
  // resolveGameOver verb, but the static measurement still parks) BEFORE its
  // op111, so no ending unlocks through it. None of
  // F2/F4-F9/F66/F67/F68 holds an op80 or a reachable op111 past the park.
  const scenario = loadScenario();
  const RUN = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const opsOf = (unit, fid) => decodeFunctionChunk(
    H(unit.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
  ).map((i) => i.opcode);
  const blockersOf = (unit, fid) => [...new Set(opsOf(unit, fid).filter((o) => !RUN.has(o)))].sort((a, b) => a - b);
  const s91 = scenario.byScene.get(91);
  for (const fid of [3, 4, 5, 6, 7, 8, 9, 70]) {
    assert.deepEqual(blockersOf(s91, fid), [], `scene-91 F${fid} drains under the merged set`);
  }
  assert.deepEqual(blockersOf(s91, 2), [], 'scene-91 F2 drains: op114 writer landed with greedy2');
  const f66 = opsOf(s91, 66);
  assert.ok(f66.indexOf(26) < f66.indexOf(111), 'F66 parks the host-gated gameover before its ending unlock');
  for (const b of [359, 360, 361, 362, 363]) {
    assert.deepEqual(opsOf(scenario.bySystem.get(b), 3), [112, 119]);
  }
  assert.ok(opsOf(scenario.bySystem.get(466), 1).includes(103), 'bank-466 F1 still carries op103 (now implemented)');
});

test('rop4 params neighbours: timer contract + token latch pins, zero-corpus caveat', () => {
  for (const code of [12, 13]) {
    const row = nativeCases.find((c) => c.code === code);
    assert.equal(row.corpusSites, 0, `cond ${code} has zero corpus sites`);
  }
  assert.ok(W.neighbours.timerContract.callers.includes('0x8be10'), 'cond-12 case body calls @0x91c44');
  assert.equal(W.neighbours.tokenC0.latch, '0x88ebc');
  assert.deepEqual(W.neighbours.tokenC0.verdictPaths,
    ['0x8986c', '0x89880', '0x8ad98', '0x91edc', '0x91fd4', '0x92314']);
  assert.deepEqual(W.neighbours.tokenC0.drains, ['0x8bfd8', '0x8c4b4']);
  assert.match(W.zeroCorpusCaveat, /fail-closed/);
});
});

// --- tests/rop4-playthrough.test.js ---
await __suiteDescribe("rop4-playthrough", async () => {
/** RoP4 honest-playthrough lane: corpus rationale + drive-discipline locks.
 *
 *  No browser here (fast, pack-4 only): this file pins WHY ending 12 via
 *  scene 51 is the single shortest real route and locks the case module to
 *  real input only (taps + keys; no VM placement, no session drive verbs).
 *  The browser proof itself lives in tests/headless/rop4-playthrough.mjs.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (p) => fs.readFileSync(p, 'utf8');
const stripComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

test('rop4 playthrough: ending 12 is DERIVED, unconditional, tap-verb, 3 steps at scene 51', () => {
  const doc = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'derived.json')));
  const r = doc.endings['12'].route;
  assert.equal(doc.endings['12'].status, 'DERIVED');
  assert.equal(r.guardClass, 'unconditional');
  assert.deepEqual(r.satisfiedBy, []);
  assert.equal(r.arrival.verb, 'tap');
  assert.equal(r.steps.length, 3);
  assert.equal(r.site.bank, 'scene');
  assert.equal(r.site.scene, 51);
  assert.equal(r.site.funcChunk, 6);
});

test('rop4 playthrough: scene-51 F6 re-decodes to op26 immediately before op111[12]', async () => {
  const op = await import(pathToFileURL(path.join(ROOT, 'src', 'packs', 'rop4', 'domain', 'opcode.js')).href);
  const W = op.FUNCTION_WIDTHS_ROP4;
  const s = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json')));
  const sc = s.scenes.find((x) => x.id === 51);
  const chunk = sc.functions.chunks.find((c) => c.id === 6);
  const buf = Buffer.from(chunk.hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < buf.length) {
    const o = buf[i++];
    const args = [...buf.subarray(i, i + W[o])];
    i += W[o];
    ops.push({ op: o, args });
  }
  const idx111 = ops.findIndex((o) => o.op === 111);
  assert.ok(idx111 > 0, 'F6 carries op111');
  assert.deepEqual(ops[idx111].args, [12]);
  assert.equal(ops[idx111 - 1].op, 26, 'death shape: op26 immediately precedes op111[12]');
});

test('rop4 playthrough: boot scene 163 holds exactly one op80 (F25 tail -> 176) and zero op111', async () => {
  const op = await import(pathToFileURL(path.join(ROOT, 'src', 'packs', 'rop4', 'domain', 'opcode.js')).href);
  const W = op.FUNCTION_WIDTHS_ROP4;
  const s = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json')));
  const sc = s.scenes.find((x) => x.id === 163);
  assert.equal(sc.functions.count, 29);
  const exits = [];
  const endings = [];
  for (const c of sc.functions.chunks) {
    const buf = Buffer.from(c.hex, 'hex');
    let k = 0;
    let idx = 0;
    while (k < buf.length) {
      const off = k;
      const o = buf[k++];
      const args = [...buf.subarray(k, k + W[o])];
      k += W[o];
      if (o === 80) exits.push({ chunk: c.id, idx, off, args });
      if (o === 111) endings.push(`F${c.id}`);
      idx += 1;
    }
  }
  // B1, corrected: the boot room is NOT fully exit-free — one transition op
  // exists (chunk-final in F25). Whether any real tap dispatches a chunk
  // that runs F25 to completion is what the browser run decides.
  assert.deepEqual(exits, [{ chunk: 25, idx: 64, off: 190, args: [176, 0] }]);
  assert.deepEqual(endings, [], 'no ending op anywhere in the boot room');
});

test('rop4 playthrough: static graph has zero outgoing edges from scene 163', () => {
  const g = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
  assert.equal(g.edges.filter((e) => e.from === 163).length, 0, 'boot room is a sink in the 416-edge placement graph');
  assert.ok(g.edges.length >= 400, 'graph fixture is the full corpus graph');
});

test('rop4 playthrough: route-park extension answers by real tap only (respondRoute stays product-side)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const code = stripComments(read(modPath));
  assert.ok(/rop4Route/.test(code), 'walk reads the published route bar table (observation only)');
  assert.ok(/playthrough-route-bar/.test(code), 'walk taps the bar through the real mouse path');
  assert.ok(
    !new RegExp(`\\.respondRoute\\s*\\(`).test(code),
    'the walk never calls the harness verb .respondRoute() (real input only)',
  );
  assert.ok(/routeNull/.test(code), 'walk observes the one-shot null after the answer');
  assert.ok(!/endingEvidence/.test(code), 'extended walk still claims no endingEvidence');
});

test('rop4 playthrough: item-popup extension answers by real tap only (dismissItemPopup stays product-side)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const code = stripComments(read(modPath));
  assert.ok(/rop4ItemPopup/.test(code), 'walk reads the published item-popup bar table (observation only)');
  assert.ok(/playthrough-item-popup-dismiss/.test(code), 'walk taps the dismiss bar through the real mouse path');
  assert.ok(/playthrough-item-popup-miss/.test(code), 'walk probes an off-bar miss and requires the park to hold (no auto-dismiss)');
  assert.ok(
    !new RegExp(`\\.dismissItemPopup\\s*\\(`).test(code),
    'the walk never calls the harness verb .dismissItemPopup() (real input only)',
  );
  assert.ok(
    /parked\|drop\):itemPopup|parked:itemPopup/.test(code),
    'walk records the honest miss-while-parked dispatch (the [p4-H3] press/drop lane publishes the off-bar no-op as drop:itemPopup)',
  );
  assert.ok(!/endingEvidence/.test(code), 'extended walk still claims no endingEvidence');
});

test('rop4 playthrough: QTE-door extension answers by real tap only (resolveQte stays product-side)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const code = stripComments(read(modPath));
  assert.ok(/playthrough-qte-door-cond-7/.test(code), 'walk reaches for F44 through the cond-7 tap');
  assert.ok(/playthrough-qte-prompt-tap/.test(code), 'walk taps the prompt through the real mouse path');
  assert.ok(
    !new RegExp(`\\.resolveQte\\s*\\(`).test(code),
    'the walk never calls the harness verb .resolveQte() (real input only)',
  );
  assert.ok(/verdictBody\?\.win, true/.test(code), 'walk asserts the sampled qteVerdict is a WIN live');
  assert.ok(/verdictBody\?\.event, 27/.test(code), 'walk asserts the audited WIN-to-27 polarity live');
  assert.ok(/rop4Scene22/.test(code), 'walk describes the scene-22 arrival, not just the transition');
  assert.ok(!/endingEvidence/.test(code), 'extended walk still claims no endingEvidence');
});

test('rop4 playthrough: product QTE branch releases through the region/timeout resolveQte with the shared tail', async () => {
  const code = stripComments(read(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'surfaces.js')));
  assert.ok(/\.wait (?:===|!==) 'qte'/.test(code), 'the host surface lane owns a qte-wait branch');
  // H4 `qte-tap-anywhere-always-wins-no-timeout`: the release now rides the
  // driver commit `(bool) => session.resolveQte(bool)` (an IN-REGION tap
  // latches true, an UNTAPPED window times out to false) — the old forced
  // `resolveQte(true)` on any tap was the bug this fix removes.
  // [rop4-parity-qte] The shipped QTE object (src/game/rop4/qte4.js on the event frame) decides: EventMgr::Process @0x8acd8 polls QTE::proc
  // @0xc5560, a finished prompt hands { win, event } to the host, which resolves the park with exactly that verdict.
  assert.ok(/session\.resolveQte\(v\.win\)/.test(code), 'the QTE object\'s own verdict releases the park (a player action or the object\'s timeout, never a forced bool)');
  assert.ok(/qteVerdict/.test(code), 'the branch samples the verdict transition synchronously');
});

test('rop4 playthrough: case module drives real input only (no session verbs, no placement)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const mod = await import(pathToFileURL(modPath).href);
  assert.ok(Array.isArray(mod.cases), 'lane module exports a cases array');
  assert.equal(mod.cases.length, 1);
  assert.equal(mod.cases[0].id, 'rop4-playthrough-ending-12');
  assert.equal(typeof mod.cases[0].run, 'function');
  const code = stripComments(read(modPath));
  for (const verb of [
    'enterScene', 'dispatchEvent', 'runToIdle', 'respondSelect', 'respondRoute',
    'resolveQte', 'resolveGameOver', 'dismissEndingQuicksave', 'loadRun',
    'advanceDialogue', 'dismissPopup', 'dismissItemPopup',
  ]) {
    assert.ok(
      !new RegExp(`\\.${verb}\\s*\\(`).test(code),
      `case module must never call the harness verb .${verb}() (real input only)`,
    );
  }
  assert.ok(!/endingEvidence/.test(code), 'blocked-walk module claims no endingEvidence');
  assert.ok(/page\.mouse\.click/.test(code), 'gameplay drive goes through the real mouse path');
  assert.ok(/page\.keyboard\.press/.test(code), 'key events are probed as real input');
});
});

// --- tests/rop4-popup-render.test.js ---
await __suiteDescribe("rop4-popup-render", async () => {
/** RoP4 item popup position proof: renders popup at two display sizes, asserts native formula.
 *
 *  Native authority (all `libroomofprey4.arm32`):
 *  - Draw routine: collect-popup draw @0x9544c (sole BL caller @0x962f4).
 *  - Camera struct S = [P+0xc0] (P = [GOT+0x328]):
 *    S+0x7c (X base) = 0 (ctor @0x97888 / init @0x968d4 store literal 0)
 *    S+0x80 (Y base) = 0 (ctor @0x97870 / init @0x968d0 store literal 0)
 *    S+0x8c (W-40) = W - 0x28 (device-derived via getGraphics @0x97c1c @0x968e4)
 *    S+0x90 (H) = H (device-derived @0x968f4)
 *    S+0x84 = (W-40)>>1 (@0x96908)
 *    S+0x88 = H>>1 (@0x96904)
 *  - Formula:
 *    Icon: X = (s16)(u16(S7c + 0x14)), Y = (s16)(u16(S80 + 0x37))
 *          -> (20,55) at 400x240 and 800x480 (constant RAM base 0)
 *    Text: x = S7c + 0x5a = 90
 *          y = S80 + 0x28 = 40 (with image) / S80 + 0x3a = 58 (text-only)
 *    Kind-3 box: X = W - 176, Y = H - 124
 *    Kind-3 text: X = W - 95, Y = H - 122
 *  - Disciplined paint predicate: pixels with alpha > 127 AND r+g+b > 30.
 *    A blank canvas scores 0.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

function mockContext() {
  const log = [];
  return {
    log,
    strokeStyle: null,
    fillStyle: null,
    strokeRect(x, y, w, h) { log.push({ op: 'strokeRect', x, y, w, h }); },
    fillRect(x, y, w, h) { log.push({ op: 'fillRect', x, y, w, h }); },
    fillText(text, x, y) { log.push({ op: 'fillText', text, x, y }); },
    putImageData(img, x, y) { log.push({ op: 'putImageData', img, x, y }); },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
  };
}

test('rop4 popup proof: blank canvas scores 0', () => {
  const blank400 = new Uint8ClampedArray(400 * 240 * 4);
  assert.equal(countRop4PaintedPixels(blank400, 400 * 240), 0, 'blank 400x240 buffer scores 0');
  const blank800 = new Uint8ClampedArray(800 * 480 * 4);
  assert.equal(countRop4PaintedPixels(blank800, 800 * 480), 0, 'blank 800x480 buffer scores 0');
});

test('rop4 popup proof: icon placement at two display sizes (400x240 and 800x480) lands at native formula (20,55)', () => {
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.equal(popupDrawsIcon(layout), true, 'kind-1 draws icon');

  // Size 1: 400x240 logical halves
  const halves400 = displayHalves({ w: 400, h: 240 }, 0, 0);
  const S400 = resolveRoP4PopupStruct(halves400);
  assert.deepEqual([S400.s7c, S400.s80, S400.s8c, S400.s90], [0, 0, 360, 240]);
  const at400 = popupIconPlacement(layout, halves400);
  assert.deepEqual({ ...at400 }, { x: 20, y: 55, w: 26, h: 28 }, 'icon lands at (20,55) at 400x240');
  assert.equal(at400.x, S400.s7c + 0x14, 'icon X follows S7c+0x14');
  assert.equal(at400.y, S400.s80 + 0x37, 'icon Y follows S80+0x37');

  // Size 2: 800x480 double display halves
  const halves800 = displayHalves({ w: 800, h: 480 }, 0, 0);
  const S800 = resolveRoP4PopupStruct(halves800);
  assert.deepEqual([S800.s7c, S800.s80, S800.s8c, S800.s90], [0, 0, 760, 480]);
  const at800 = popupIconPlacement(layout, halves800);
  assert.deepEqual({ ...at800 }, { x: 20, y: 55, w: 26, h: 28 }, 'icon lands at (20,55) at 800x480');
  assert.equal(at800.x, S800.s7c + 0x14, 'icon X follows S7c+0x14');
  assert.equal(at800.y, S800.s80 + 0x37, 'icon Y follows S80+0x37');

  // Default resolution without explicit halves also yields (20,55)
  const atDefault = popupIconPlacement(layout);
  assert.deepEqual({ ...atDefault }, { x: 20, y: 55, w: 26, h: 28 }, 'default live resolution lands at (20,55)');
});

test('rop4 popup proof: text-only popup uses y=58, image popup uses y=40, both use x=90', () => {
  // Text-only popup: kind-0 (op48 item)
  const itemLayout = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 });
  assert.equal(popupDrawsIcon(itemLayout), false, 'op48 is text-only');
  const textOnlyOrigin = popupTextOrigin(itemLayout);
  assert.deepEqual({ ...textOnlyOrigin }, { x: 90, y: 58 }, 'text-only uses (90,58)');

  // Text-only popup: kind-2 (op114 keyword)
  const kwLayout = layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 });
  assert.equal(popupDrawsIcon(kwLayout), false, 'op114 is text-only');
  const kwOrigin = popupTextOrigin(kwLayout);
  assert.deepEqual({ ...kwOrigin }, { x: 90, y: 58 }, 'op114 text-only uses (90,58)');

  // Image popup: kind-1 (op117 profile)
  const profileLayout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.equal(popupDrawsIcon(profileLayout), true, 'op117 has image');
  const imgOrigin = popupTextOrigin(profileLayout);
  assert.deepEqual({ ...imgOrigin }, { x: 90, y: 40 }, 'image popup text uses (90,40)');

  // Describe draw records include textOrigin matching the formula
  const descTextOnly = describeRoP4ItemPopupDraw(itemLayout);
  assert.deepEqual({ ...descTextOnly.textOrigin }, { x: 90, y: 58 }, 'describe draw carries text-only y=58');
  const labelCall = descTextOnly.calls.find((c) => c.kind === 'item-popup-label');
  assert.deepEqual({ ...labelCall.at }, { x: 90, y: 58 }, 'label call placed at (90,58)');

  const descImage = describeRoP4ItemPopupDraw(profileLayout);
  assert.deepEqual({ ...descImage.textOrigin }, { x: 90, y: 40 }, 'describe draw carries image y=40');
  const imgLabelCall = descImage.calls.find((c) => c.kind === 'item-popup-label');
  assert.deepEqual({ ...imgLabelCall.at }, { x: 90, y: 40 }, 'image label call placed at (90,40)');
});

test('rop4 popup proof: renders popup to canvas at two display sizes and scores > 0', async () => {
  const { createRoP4Boot } = await import("../../../src/packs/rop4/adapters/boot.js");
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  const cg = await boot.cgPixels();
  const cgMap = cg.pixels;

  // Test render at 400x240
  const ctx400 = mockContext();
  const halves400 = displayHalves({ w: 400, h: 240 }, 0, 0);
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  const rep400 = paintRoP4ItemPopup(ctx400, cgMap, layout, halves400);
  assert.deepEqual({ ...rep400.textOrigin }, { x: 90, y: 40 });
  // [tick-fix] audit H9: the kind-1 icon CENTRES on its anchor (@0x95658 -> leaf @0x6835c/@0x68368): placedAt is the centred box, the anchor point stays (20,55)
  assert.deepEqual({ ...rep400.icon.placedAt }, { x: 7, y: 41, w: 26, h: 28 });
  assert.deepEqual({ ...rep400.icon.anchor }, { x: 20, y: 55, w: 26, h: 28 });
  assert.equal(rep400.icon.painted, 373, 'icon paints 373 disciplined pixels');
  const iconCall400 = ctx400.log.find((c) => c.op === 'putImageData');
  assert.ok(iconCall400, 'icon putImageData invoked');
  assert.equal(iconCall400.x, 7); // [tick-fix] H9 centred
  assert.equal(iconCall400.y, 41);
  const textCall400 = ctx400.log.find((c) => c.op === 'fillText' && c.text.includes('#10'));
  assert.ok(textCall400, 'text fillText invoked');
  assert.equal(textCall400.x, 90);
  assert.equal(textCall400.y, 40);

  // Test render at 800x480
  const ctx800 = mockContext();
  const halves800 = displayHalves({ w: 800, h: 480 }, 0, 0);
  const rep800 = paintRoP4ItemPopup(ctx800, cgMap, layout, halves800);
  assert.deepEqual({ ...rep800.textOrigin }, { x: 90, y: 40 });
  assert.deepEqual({ ...rep800.icon.placedAt }, { x: 7, y: 41, w: 26, h: 28 }); // [tick-fix] H9 centred box (design words are display-independent)
  assert.equal(rep800.icon.painted, 373, 'icon paints 373 disciplined pixels at 800x480');
  const iconCall800 = ctx800.log.find((c) => c.op === 'putImageData');
  assert.ok(iconCall800, 'icon putImageData invoked at 800x480');
  assert.equal(iconCall800.x, 7); // [tick-fix] H9 centred
  assert.equal(iconCall800.y, 41);

  // Test composite into buffer at 400x240: scores 373 painted pixels (blank scored 0)
  const target400 = { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) };
  assert.equal(countRop4PaintedPixels(target400.data, 400 * 240), 0, 'buffer starts blank');
  const icon = resolvePopupIconPixels(cgMap);
  const comp400 = compositePopupIcon(target400, icon, { x: 20, y: 55 });
  assert.equal(comp400.painted, 377, 'compositePopupIcon writes 377 non-transparent pixels');
  assert.equal(countRop4PaintedPixels(target400.data, 400 * 240), 373, 'buffer scores 373 disciplined painted pixels');

  // Test composite into buffer at 800x480: scores 373 painted pixels (blank scored 0)
  const target800 = { width: 800, height: 480, data: new Uint8ClampedArray(800 * 480 * 4) };
  assert.equal(countRop4PaintedPixels(target800.data, 800 * 480), 0, '800 buffer starts blank');
  const comp800 = compositePopupIcon(target800, icon, { x: 20, y: 55 });
  assert.equal(comp800.painted, 377, 'compositePopupIcon writes 377 non-transparent pixels');
  assert.equal(countRop4PaintedPixels(target800.data, 800 * 480), 373, '800 buffer scores 373 disciplined painted pixels');
});

test('rop4 popup proof: kind-3 device-derived box and text follow live halves (W-176, H-124)', () => {
  // At 400x240
  const halves400 = displayHalves({ w: 400, h: 240 }, 0, 0);
  const geom400 = popupKind3Geometry(halves400);
  assert.deepEqual(geom400.box, { x: 224, y: 116 }, 'kind-3 box at 400x240: (400-176, 240-124) = (224,116)');
  assert.deepEqual(geom400.text, { x: 305, y: 118 }, 'kind-3 text at 400x240: (400-95, 240-122) = (305,118)');

  // At 800x480
  const halves800 = displayHalves({ w: 800, h: 480 }, 0, 0);
  const geom800 = popupKind3Geometry(halves800);
  assert.deepEqual(geom800.box, { x: 624, y: 356 }, 'kind-3 box at 800x480: (800-176, 480-124) = (624,356)');
  assert.deepEqual(geom800.text, { x: 705, y: 358 }, 'kind-3 text at 800x480: (800-95, 480-122) = (705,358)');
});
});

// --- tests/rop4-reach2.test.js ---
await __suiteDescribe("rop4-reach2", async () => {
/** RoP4 reachability restated WITH the dispatch edge class (RoP4 job).
 *
 * The placement+entry+C-chain model (60 scenes / 95 banks / 14 of 35 ending
 * scenes) has no rows for the func->cond dispatch edges that op35 (event-goto)
 * and op41 (routeSelect answers) create via CheckAndDoEvent(0xFF, evt) ->
 * DoEvent @0xa0010 -> getToken(cond bank) @0x9fa74 -> doEvent @0x9fc94.
 * This file folds that edge class in through the committed evtIdx rule
 * (src/game/rop4/events4.js: resolveEvtIdx/condFuncRefs, bounded by each
 * scene's cond count; a miss is a silent no-op, never chunk 0) and re-runs
 * the BFS to fixpoint at the same static-candidate bar (guards ignored).
 *
 * Owns: this file + tests/fixtures/rop4-reach2/. Reads only: src/game/rop4/*,
 * tests/fixtures/rop4-{scenario,graph,entry-edges,routeselect,drain,coverage,endings}/.
 * No browser. No src/ writes. No VM diff.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const graph = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json'), 'utf8'));
const entryClosure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
const reachNote = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'reachability.json'), 'utf8'));
const route = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json'), 'utf8'));
const dispFx = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'dispatch-edges.json'), 'utf8'));
const drain = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8'));

const W = FUNCTION_WIDTHS_ROP4;
const routeById = new Map(route.rows.map((r) => [r.id, r]));

function funcOps(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    const list = [];
    while (i < b.length) {
      const o = b[i++];
      const n = W[o];
      const p = [...b.subarray(i, i + n)];
      i += n;
      list.push([o, p]);
    }
    list.forEach(([o, p], j) => {
      if (o === want) out.push({ unit: rec.id, chunk: c.id, ops: p, final: j === list.length - 1 });
    });
  }
  return out;
}

function allOpSites(want) {
  const out = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const s of funcOps(rec, want)) {
      out.push({ ...s, sys: scenario.bySystem.has(rec.id), rec });
    }
  }
  return out;
}

function op80Of(rec, condId) {
  let refs;
  try {
    refs = condFuncRefs(rec, condId);
  } catch {
    return [];
  }
  const fb = new Map(rec.functions.chunks.map((c) => [c.id, c]));
  const out = [];
  for (const r of refs) {
    const f = fb.get(r.func);
    if (f && f.hex) for (const t of findOp80Targets(f.hex)) out.push(t.target);
  }
  return out;
}

function s16(lo, hi) {
  let v = lo | (hi << 8);
  if (v > 32767) v -= 65536;
  return v;
}

const p34byHost = new Map();
for (const p of dispFx.op34.pairs) {
  const k = (p.sys ? 'b' : 's') + p.scene;
  if (!p34byHost.has(k)) p34byHost.set(k, []);
  p34byHost.get(k).push(p);
}

function hostDispatchEvts(rec, isSys) {
  const evts = [];
  for (const s of funcOps(rec, 35)) evts.push({ evt: s.ops[0], kind: 'op35' });
  for (const s of funcOps(rec, 41)) {
    const row = routeById.get(s.ops[0]);
    if (row) for (const d of row.dst) evts.push({ evt: d, kind: 'op41' });
  }
  for (const p of (p34byHost.get((isSys ? 'b' : 's') + rec.id) || [])) {
    for (const t of [p.t2, p.t3]) evts.push({ evt: t, kind: 'op34' });
  }
  return evts;
}

function buildBfs() {
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  for (const e of graph.entry.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  const sToB = new Map();
  const bToS = new Map();
  const bToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set();
    for (const x of funcOps(rec, 80)) {
      const v = s16(x.ops[0], x.ops[1]);
      if (v >= 172 && v <= 310) st.add(v + 172);
    }
    if (st.size > 0) sToB.set(rec.id, st);
  }
  for (const rec of scenario.bySystem.values()) {
    const vs = funcOps(rec, 80).map((x) => s16(x.ops[0], x.ops[1]));
    const ts = new Set(vs.filter((v) => v >= 0 && v <= 171));
    const tb = new Set(vs.filter((v) => v >= 172 && v <= 310).map((v) => v + 172));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const dSS = new Map();
  const dSB = new Map();
  const dBS = new Map();
  const dBB = new Map();
  const add = (m, k, v) => {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k).add(v);
  };
  for (const rec of scenario.byScene.values()) {
    for (const { evt } of hostDispatchEvts(rec, false)) {
      let r;
      try {
        r = resolveEvtIdx(rec, evt);
      } catch {
        continue;
      }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dSS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dSB, rec.id, t + 172);
      }
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const { evt } of hostDispatchEvts(rec, true)) {
      let r;
      try {
        r = resolveEvtIdx(rec, evt);
      } catch {
        continue;
      }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dBS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dBB, rec.id, t + 172);
      }
    }
  }
  function bfs(useDisp) {
    const seenS = new Set([0]);
    const seenB = new Set();
    const q = [['s', 0]];
    while (q.length > 0) {
      const [kind, id] = q.pop();
      if (kind === 's') {
        for (const t of (adj.get(id) || [])) {
          if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        }
        for (const b of (sToB.get(id) || [])) {
          if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        }
        if (useDisp) {
          for (const t of (dSS.get(id) || [])) {
            if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
          }
          for (const b of (dSB.get(id) || [])) {
            if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
          }
        }
      } else {
        for (const t of (bToS.get(id) || [])) {
          if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        }
        for (const b of (bToB.get(id) || [])) {
          if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        }
        if (useDisp) {
          for (const t of (dBS.get(id) || [])) {
            if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
          }
          for (const b of (dBB.get(id) || [])) {
            if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
          }
        }
      }
    }
    return { seenS, seenB };
  }
  return {
    bfs, dSS, dSB, dBS, dBB,
  };
}

const G = buildBfs();
const sizeOf = (m) => [...m.values()].reduce((a, s) => a + s.size, 0);

test('rop4 reach2: op35 census resolves through the committed evtIdx rule', () => {
  const sites = allOpSites(35);
  assert.equal(sites.length, FIX.dispatch.op35.sites);
  assert.equal(sites.length, 311);
  assert.ok(sites.every((s) => s.final), 'all 311 op35 sites are chunk-final');
  const dom = [...new Set(sites.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.ok(!dom.includes(255), 'zero 0xFF sites');
  assert.deepEqual(dom, [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 14, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34]);
  let resolved = 0;
  const dangles = [];
  for (const s of sites) {
    const r = resolveEvtIdx(s.rec, s.ops[0]);
    if (r.status === 'chunk') resolved += 1;
    else dangles.push(`${s.sys ? 'bank' : 'scene'}${s.unit} F${s.chunk} evt${s.ops[0]} condCount${s.rec.conditions.count}`);
  }
  assert.equal(resolved, FIX.dispatch.op35.resolved);
  assert.equal(resolved, 306);
  assert.deepEqual(dangles.sort(), [
    'scene0 F10 evt24 condCount7',
    'scene0 F12 evt31 condCount7',
    'scene0 F4 evt26 condCount7',
    'scene0 F7 evt30 condCount7',
    'scene56 F26 evt30 condCount30',
  ]);
});

test('rop4 reach2: op41 answers and op34 pairs resolve; QTE/op45 stay unresolved', () => {
  const s41 = allOpSites(41);
  assert.equal(s41.length, 22);
  assert.equal(route.rows.length, 22);
  let answers = 0;
  let resolved = 0;
  for (const s of s41) {
    const row = routeById.get(s.ops[0]);
    assert.ok(row, `route ${s.ops[0]} must exist`);
    for (const d of row.dst) {
      answers += 1;
      assert.ok(d >= 1 && d <= 8, `route dst ${d} stays inside cond events 1..8`);
      if (resolveEvtIdx(s.rec, d).status === 'chunk') resolved += 1;
    }
  }
  assert.equal(answers, 29);
  assert.equal(resolved, FIX.dispatch.answers.op41.resolved);
  assert.equal(resolved, 29);
  assert.equal(dispFx.op34.count, 31);
  let a34 = 0;
  let r34 = 0;
  for (const p of dispFx.op34.pairs) {
    const rec = p.sys ? scenario.bySystem.get(p.scene) : scenario.byScene.get(p.scene);
    for (const t of [p.t2, p.t3]) {
      a34 += 1;
      if (resolveEvtIdx(rec, t).status === 'chunk') r34 += 1;
    }
  }
  assert.equal(a34, 62);
  assert.equal(r34, FIX.dispatch.answers.op34.resolved);
  // Unresolved producer classes: counted, never guessed.
  assert.equal(allOpSites(38).length, 125);
  assert.equal(allOpSites(45).length, 161);
  assert.equal(FIX.dispatch.unresolvedProducers.qte.slice(0, 3), '125');
});

test('rop4 reach2: base BFS reproduces the committed 60/95/14 closure', () => {
  const base = G.bfs(false);
  assert.deepEqual([...base.seenS].sort((a, b) => a - b), entryClosure.scenes);
  assert.equal(base.seenS.size, FIX.base.sceneCount);
  assert.equal(base.seenB.size, FIX.base.bankCount);
  assert.deepEqual(entryClosure.endingScenesHit, FIX.base.endingsHit);
  assert.equal(entryClosure.endingHitCount, 14);
  assert.equal(reachNote.endingScenes.length, 35);
});

test('rop4 reach2: dispatch edge rows are small and explicit', () => {
  assert.equal(sizeOf(G.dSS), FIX.dispatch.edgeRowsDedup.dSS);
  assert.equal(sizeOf(G.dSB), FIX.dispatch.edgeRowsDedup.dSB);
  assert.equal(sizeOf(G.dBS), FIX.dispatch.edgeRowsDedup.dBS);
  assert.equal(sizeOf(G.dBB), FIX.dispatch.edgeRowsDedup.dBB);
  assert.equal(sizeOf(G.dSS) + sizeOf(G.dSB) + sizeOf(G.dBS) + sizeOf(G.dBB),
    FIX.dispatch.edgeRowsDedup.total);
  // Spot anchors for the newly-reached endings.
  assert.ok((G.dSS.get(28) || new Set()).has(1), 's28 op41 route0 -> C1 -> 1');
  assert.ok((G.dSS.get(46) || new Set()).has(33), 's46 op41 -> C3 -> 33');
  assert.ok((G.dSS.get(46) || new Set()).has(51), 's46 op41 -> C4 -> 51');
  assert.ok((G.dSS.get(22) || new Set()).has(34), 's22 op35[1] -> C1 -> 34');
  assert.ok((G.dSS.get(79) || new Set()).has(58), 's79 op35[25] -> C25 -> 58');
});

test('rop4 reach2: restated fixpoint is 134 scenes / 95 banks / 29 ending scenes', () => {
  const rest = G.bfs(true);
  const scenes = [...rest.seenS].sort((a, b) => a - b);
  assert.deepEqual(scenes, FIX.restated.scenes);
  assert.equal(rest.seenS.size, 134);
  assert.equal(rest.seenB.size, 95);
  assert.deepEqual([...rest.seenB].sort((a, b) => a - b), entryClosure.banks);
  const hit = reachNote.endingScenes.filter((s) => rest.seenS.has(s));
  const missed = reachNote.endingScenes.filter((s) => !rest.seenS.has(s));
  assert.deepEqual(hit, FIX.restated.endingsHit);
  assert.deepEqual(missed, FIX.restated.endingMissed);
  assert.equal(hit.length, 29);
  assert.deepEqual(hit.filter((s) => !FIX.base.endingsHit.includes(s)),
    FIX.restated.newlyReachedEndings);
  assert.equal(FIX.restated.newlyReachedEndingsCount, 15);
  // The sibling one-round number is contradicted with evidence: dispatch-reached
  // scenes carry placement rows the one-round closure never iterated.
  for (const [f, t] of [[1, 22], [4, 12], [5, 7]]) {
    assert.ok(graph.edges.some((e) => e.from === f && e.target === t),
      `placement ${f}->${t} must exist and fire once dispatch reaches ${f}`);
  }
  // The 8 sibling 'new banks' are v-targets whose assets were already reached.
  for (const v of [176, 177, 201, 208, 283, 285, 288, 293]) {
    assert.ok(entryClosure.banks.includes(v + 172), `asset ${v + 172} already in base 95`);
  }
});

test('rop4 reach2: each still-dark ending scene names its nearest missing link', () => {
  const rest = G.bfs(true);
  const isR = (s) => rest.seenS.has(s);
  assert.ok(isR(8) && !isR(19), 's8 reached, s19 dark (blocks 23)');
  assert.ok(funcOps(scenario.byScene.get(8), 35).length === 0
    && funcOps(scenario.byScene.get(8), 41).length === 0
    && funcOps(scenario.byScene.get(8), 34).length === 0,
  's8 has no resolvable dispatch class: only op38 QTE sites');
  assert.ok(graph.edges.filter((e) => e.from === 8).length === 0, 's8 has zero placement rows');
  assert.ok(isR(43) && !isR(44), 's43 reached, s44 dark (blocks 60)');
  assert.ok(isR(86) && !isR(156), 's86 reached, s156 dark (blocks 157)');
  assert.ok(!funcOps(scenario.byScene.get(86), 35).map((s) => s.ops[0]).includes(10),
    's86 produces no evt 10 for C10->F3->156');
  assert.ok(isR(150) && !isR(151), 's150 reached, s151 dark (blocks 154)');
  assert.ok(!funcOps(scenario.byScene.get(150), 35).map((s) => s.ops[0]).includes(28),
    's150 produces no evt 28 for C28->F30->151');
  assert.equal(graph.edges.filter((e) => e.from === 150 && e.target === 151).length, 0);
  // b376 is a dead C-entry: no static op80 source corpus-wide.
  let b376src = 0;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const x of funcOps(rec, 80)) {
      if (s16(x.ops[0], x.ops[1]) === 204) b376src += 1; // 204 + 172 = 376
    }
  }
  assert.equal(b376src, 0, 'bank 376 has no static op80 source (blocks one parent of 88)');
  // 161 has no static parent outside dark s159 and no entry edge at all.
  assert.equal(graph.edges.filter((e) => e.target === 161).length, 0);
  assert.equal((graph.entry.edges || []).filter((e) => e.target === 161).length, 0);
  // Placement guard bar, committed: 340 of 341 guarded.
  const placements = graph.placements;
  assert.equal(placements, 341);
  assert.equal(graph.guarded.placements, FIX.placementsGuarded.guarded);
});

test('rop4 reach2: reachable-AND-draining intersection for op80 and op111', () => {
  const IMPL = new Set(drain.implementedOps);
  const PEND = new Set(drain.pending.ops);
  const opsOf = (hex) => {
    const b = Buffer.from(hex, 'hex');
    const out = [];
    let i = 0;
    while (i < b.length) {
      const o = b[i++];
      i += W[o];
      out.push(o);
    }
    return out;
  };
  const drains = (hex, extra) => opsOf(hex).every((o) => IMPL.has(o) || (extra && PEND.has(o)));
  const rest = G.bfs(true);
  const baseSet = new Set(entryClosure.scenes);
  const bankSet = new Set(entryClosure.banks);
  const op80scene = [];
  for (const rec of scenario.byScene.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex || !opsOf(c.hex).includes(80)) continue;
      op80scene.push({ scene: rec.id, hex: c.hex });
    }
  }
  assert.equal(op80scene.length, FIX.drain.op80.sceneChunksTotal);
  const count = (set, extra) => {
    let reach = 0;
    let both = 0;
    for (const c of op80scene) {
      if (!set.has(c.scene)) continue;
      reach += 1;
      if (drains(c.hex, extra)) both += 1;
    }
    return { reach, both };
  };
  assert.deepEqual(count(baseSet, false), {
    reach: FIX.drain.op80.reachBase, both: FIX.drain.op80.bothBaseToday,
  });
  assert.equal(FIX.drain.op80.bothBaseToday, 104);
  assert.deepEqual(count(rest.seenS, false).both, FIX.drain.op80.bothRestToday);
  assert.deepEqual(count(rest.seenS, true).both, FIX.drain.op80.bothRestPending);
  // op111: under the merged set 50 scene-local + 74 bank op111 chunks drain
  // (static drain: the chunk stops halting — reaching the chunk through its
  // cond guard and unlocking through gameover/quicksave are separate walls),
  // so all 29 of the 29 fixpoint ending scenes are reachable+draining.
  // (74th bank chunk is bank:455:F0, whose only blocker was op43.)
  let s111 = 0;
  let b111 = 0;
  let drainS = 0;
  let drainB = 0;
  for (const rec of scenario.byScene.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex || !opsOf(c.hex).includes(111)) continue;
      s111 += 1;
      if (drains(c.hex, false)) drainS += 1;
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex || !opsOf(c.hex).includes(111)) continue;
      b111 += 1;
      if (drains(c.hex, false)) drainB += 1;
    }
  }
  assert.equal(s111, FIX.drain.op111.sceneChunksTotal);
  assert.equal(b111, FIX.drain.op111.bankChunksTotal);
  assert.equal(drainS, 50);
  assert.equal(drainB, 74);
  assert.equal(FIX.endingAndDraining.today, 29);
  assert.equal(FIX.endingAndDraining.postPending, 29);
  assert.deepEqual(FIX.endingAndDraining.scenes,
    [6, 7, 8, 33, 34, 51, 58, 67, 70, 71, 75, 77, 79, 83, 86, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  void bankSet;
});
});

// --- tests/rop4-route-replay.test.js ---
await __suiteDescribe("rop4-route-replay", async () => {
/** RoP4 route replay — the 36 derived routes walked on the live VM (no browser).
 *
 * Uses tests/fixtures/rop4-routes/_replay.mjs: loader-frame scene/bank entry,
 * corpus-recorded guard satisfiers through the VM's own bank writers, tap (2)
 * or dynamic (255) dispatch of the gate cond chunk, drain with the per-opcode
 * wait seams, stall limit 9000. Arrival = op111[N] ending effect after the
 * dispatch mark + profile end-bit — never the drain state alone.
 *
 * Gameover scope (settled): the drain resolves EVERY op26 hold through
 * session.resolveGameOver — entry drain as well as run drain — exactly as
 * the browser host does (boot.js runToIdle parks honestly at any host-gated
 * wait; resolveGameover is the unconditional release verb after any park,
 * entry or run, followed by presentEndingIfReached over the pre-resolve
 * window). Each park and each resolve is counted (log.gameovers /
 * log.gameoverResolves); a route that parks reports its hold only if the
 * resolve throws. Exempting entry would model a player who confirms
 * gameovers mid-route but not on entry — an incoherent host.
 *
 * Headline (locked below, drift fails loudly):
 *  - unconditional 25: ARRIVED 20/25 — 3 direct (37, 38, 39, no gameover on
 *    the path) + 2 gallery credits (35, 36) + 15 past the resolved op26 hold
 *    (0, 3, 4, 7, 8, 10, 15, 18, 19, 20, 27, 28, 31, 33, 34: the chunk parks
 *    op26 one instruction before the site, the mapped FreeGameOver release
 *    resumes the chunk, op111 fires live; routes 18/20/35/36/37/38 complete
 *    during loader entry and terminate at op39's ChangeFrame(1, 0) titleReturn
 *    without re-dispatching on the terminated GameFrame);
 *    ENTRY-THROW 0/25; ENTRY-NAVIGATED 4/25 (5, 6, 12, 30);
 *    ENTRY-TITLE-RETURN 1/25 (ending 21 on scene 86: the bar-0 entry battle
 *    routes F0 -> F5 -> F7 -> BattleEnd(20) -> C20 -> F2 and terminates the
 *    GameFrame at ending 20's op39 ChangeFrame(1, 0) before C5 can run; C5 ->
 *    F1 is proven on an explicit fresh-session boundary fixture below).
 *  - PARKED-GAMEOVER 0/25, ENTRY-GAMEOVER 0/25: the resolve scope closed
 *    both groups. Any reappearance means the gameover gate re-closed over
 *    a site (or the resolve regressed) — a VM regression, never silent
 *    drift.
 *  - satisfiable 11 (satisfy:true): ARRIVED 11/11 (every recorded satisfier
 *    latched — zero GATE-HELD, zero SATISFIER-FAILED — including 13/26/29/32
 *    past their cleared op117/op116 walls and 17 past its scripted return,
 *    then past the resolved hold to the site); ENTRY-THROW 0/11.
 * No route hit the stall limit; no dispatch queued the wrong chunk.
 */


const scenario = loadReplayScenario();

const UNCONDITIONAL = [0, 3, 4, 5, 6, 7, 8, 10, 12, 15, 18, 19, 20, 21, 27, 28, 30, 31, 33, 34, 35, 36, 37, 38, 39];
const SATISFIABLE = [1, 2, 9, 11, 13, 14, 16, 17, 26, 29, 32];

const unconResults = new Map(UNCONDITIONAL.map((n) => [n, replayEnding(n, { scenario })]));
const satResults = new Map(SATISFIABLE.map((n) => [n, replayEnding(n, { satisfy: true, scenario })]));

/* Former loader-entry fail-closed walls, all landed with creditstaff/screen95:
 * ending-5's op95 wall (map 19 chunk 0 offset 109, case @0x8b2fc) and
 * endings-35/36's op43 walls (maps 455/456, case @0x8b65c). No unconditional
 * route walls on loader entry anymore (asserted in the no-ENTRY-THROW test,
 * not just unlisted). */

function checkArrived(n, res, { resolved }) {
  assert.equal(res.status, 'ARRIVED', `ending-${n}: ${res.status} — ${res.detail}`);
  assert.match(res.detail, new RegExp(`op111\\[${n}\\] F\\d+@\\d+ unlocked (via .+ )?\\(profile bit 1\\)`), `ending-${n} unlocks its site with the profile bit`);
  // The resolve path is pinned, not just the arrival: a resolved arrival
  // parked at least once (gameover count) and every park resolved; a
  // direct arrival never parked. A resolve that starts throwing would move
  // the route out of this group instead of hiding inside it.
  assert.equal(res.log?.gameovers ?? null, resolved ? res.log?.gameoverResolves : 0, `ending-${n} parks and resolves pair up`);
  if (resolved) {
    assert.ok((res.log?.gameovers ?? 0) >= 1, `ending-${n} arrived past a resolved hold — the park must be counted`);
  }
  assert.equal(res.entryDrain?.stopped ?? null, 'idle', `ending-${n} entry settles idle`);
  if (res.runDrain !== null && res.runDrain !== undefined) {
    assert.equal(res.runDrain.stopped, 'idle', `ending-${n} run settles idle past the unlock`);
  }
}

test('rop4 replay: unconditional routes that arrive with no gameover on the path (3/25)', () => {
  // Movement out of this group (into the resolved group) means a gameover
  // hold appeared over the site — a VM change, never silent drift.
  for (const n of [37, 38, 39]) {
    const res = unconResults.get(n);
    checkArrived(n, res, { resolved: false });
    assert.equal(res.titleReturn?.type ?? null, 'titleReturn', `ending-${n} terminates at op39 titleReturn`);
    assert.equal(res.titleReturn?.due ?? null, true, `ending-${n} titleReturn is due on the idle tick`);
  }
  assert.equal(unconResults.get(37).via, 'entry');
  assert.equal(unconResults.get(38).via, 'entry');
  assert.equal(unconResults.get(39).runDrain?.stopped, 'idle');
});

test('rop4 replay: unconditional routes that arrive past the resolved op26 hold (15/25)', () => {
  // Movement out of this group back to PARKED-GAMEOVER means the resolve
  // regressed; movement to ENTRY-THROW means a loader wall re-appeared.
  // Either is VM progress or regress — the park counts stay pinned here.
  for (const n of [0, 3, 4, 7, 8, 10, 15, 18, 19, 20, 27, 28, 31, 33, 34]) {
    checkArrived(n, unconResults.get(n), { resolved: true });
  }
  // Routes whose ending chunk closes with op39 (27 42) leave pendingRequest
  // at titleReturn; routes closing with 72 72 42 (save tail, no op39) leave
  // pendingRequest null. Routes 18 and 20 complete in the entry drain itself
  // (single gameover park/resolve, no second dispatch on a dead GameFrame).
  for (const n of [0, 10, 15, 18, 20, 27, 28, 34]) {
    assert.equal(unconResults.get(n).titleReturn?.type ?? null, 'titleReturn', `ending-${n} ends at op39 titleReturn`);
  }
  for (const n of [3, 4, 7, 8, 19, 31, 33]) {
    assert.equal(unconResults.get(n).titleReturn, null, `ending-${n} ends at op42 save tail without titleReturn`);
  }
  for (const n of [18, 20]) {
    const res = unconResults.get(n);
    assert.equal(res.via, 'entry', `ending-${n} arrives via entry auto-chain before op39 titleReturn`);
    assert.equal(res.runDrain, null, `ending-${n} does not re-dispatch on the terminated GameFrame`);
    assert.equal(res.log?.gameovers, 1, `ending-${n} parks gameover once`);
    assert.equal(res.log?.gameoverResolves, 1, `ending-${n} resolves gameover once`);
  }
});

test('rop4 replay: no unconditional route walls on loader entry (0/25)', () => {
  // The three entry walls (ending-5 op95, endings-35/36 op43) all drained
  // with the creditstaff/screen95 landing: any ENTRY-THROW here means a
  // loader opcode broke under a landed route — the wall names itself,
  // re-pin only from a fresh measurement.
  for (const n of UNCONDITIONAL) {
    const res = unconResults.get(n);
    assert.notEqual(res.status, 'ENTRY-THROW', `ending-${n} still walled: ${res.detail}`);
  }
  assert.deepEqual(
    [...unconResults.values()].filter((r) => r.status === 'ENTRY-THROW').length,
    0,
    'no unconditional ENTRY-THROW remains',
  );
});

test('rop4 replay: gallery endings arrive past the resolved credits hold (35/36)', () => {
  // Movement out of this group back to ENTRY-THROW means the credits
  // resolve regressed; movement to PARKED means a hold stopped resolving.
  // The resolve path is pinned, not just the arrival: every credits park
  // resolved (FreeStaff @0x7ff90 via resolveCredits) and the entry drain
  // settles idle at op39's titleReturn without re-dispatching on the
  // terminated GameFrame. Neither ending parks gameover (gallery ids, no op26).
  for (const n of [35, 36]) {
    const res = unconResults.get(n);
    assert.equal(res.status, 'ARRIVED', `ending-${n}: ${res.status} — ${res.detail}`);
    assert.equal(res.via, 'entry', `ending-${n} completes during entry drain`);
    assert.match(res.detail, new RegExp(`op111\\[${n}\\] F\\d+@\\d+ unlocked (via .+ )?\\(profile bit 1\\)`), `ending-${n} unlocks its site with the profile bit`);
    assert.equal(res.log?.gameovers ?? 0, 0, `ending-${n} never parks gameover`);
    assert.equal(res.log?.credits, 1, `ending-${n} walks its single credits roll`);
    assert.equal(res.log?.creditsResolves, 1, `ending-${n} resolves its single credits roll`);
    assert.equal(res.entryDrain?.stopped ?? null, 'idle', `ending-${n} entry settles idle`);
    assert.equal(res.runDrain, null, `ending-${n} does not re-dispatch after op39 titleReturn`);
    assert.equal(res.titleReturn?.type ?? null, 'titleReturn', `ending-${n} terminates at op39 titleReturn`);
  }
  assert.match(unconResults.get(35).detail, /op111\[35\] F0@213 unlocked/, 'ending-35 unlocks in-chunk with its roll');
  assert.match(unconResults.get(36).detail, /op111\[36\] F1@22 unlocked/, 'ending-36 unlocks one chunk past its roll');
});

test('rop4 replay: ending-21 default entry terminates at ending-20 op39 titleReturn; fresh-session boundary unlocks op111[21]', () => {
  // On scene 86, C0 -> F0 runs an entry battle whose bar-0 select answers
  // ([0, 0]) route F0 -> F5 -> F7 -> op59(CalcBattleParam) -> BattleEnd(20)
  // -> C20 -> F2, which unlocks op111[20] and executes op39 (ChangeFrame(1, 0)
  // @0x89480 -> @0x895f0). Natively that frees the GameFrame, so replayEnding(21)
  // retains session.pendingRequest = { type: 'titleReturn', mapId: 86, due: true }
  // and reports ENTRY-TITLE-RETURN rather than erasing pendingRequest to
  // dispatch C5 on a dead GameFrame.
  const res = unconResults.get(21);
  assert.equal(res.status, 'ENTRY-TITLE-RETURN', `ending-21: ${res.status} — ${res.detail}`);
  assert.deepEqual(res.titleReturn, { type: 'titleReturn', mapId: 86, due: true });
  assert.equal(res.runDrain, null);
  assert.equal(res.log?.gameovers, 1);
  assert.equal(res.log?.gameoverResolves, 1);
  assert.match(res.detail, /entry terminated at titleReturn on map 86 .* route dispatch C5 unreachable/);

  // Fresh-session boundary fixture (direct C5 facade dispatch on an
  // un-terminated scene-86 session): proves the C5 -> F1@281 terminal chain
  // in isolation without mutating a post-op39 session.
  const session = freshReplaySession(scenario);
  const log = { ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0, gameoverResolves: 0, credits: 0, creditsResolves: 0 };
  session.loadMap(86);
  session.funcQueue.length = 0;
  session.wait = null;
  assert.equal(session.pendingRequest, null, 'boundary session has no prior titleReturn');
  assert.equal(session.dispatchEvent(2, 5), true, 'C5 dispatches on live scene-86 session');
  assert.equal(drainSession(session, log).stopped, 'idle', 'C5 -> F1 drains to idle');
  assert.equal(getSwitchEnd(session.profile, 21, ROP4_ENDING_LAYOUT), 1, 'C5 -> F1 unlocks end-bit 21');
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 21), 'C5 -> F1 emits op111[21]');
  assert.equal(log.gameovers, 1, 'F1 parks gameover once before op111[21]');
  assert.equal(log.gameoverResolves, 1, 'F1 resolves gameover once');
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 86, due: true }, 'F1 ends at op39 titleReturn');
});

test('rop4 replay: ending-6 entry resolves its hold, fires pre-dispatch, and settles in map 175', () => {
  // The entry gameover hold sits one instruction before the op111[6] site,
  // so the boot-mirror resolve walks the site during ENTRY: the unlock is
  // real (profile bit 1) but pre-dispatch, hence not an arrival. The F1
  // tail then walks 23 -> 29 -> 164 -> ... -> 171 -> 172(= asset 344, first
  // Band-C system bank) -> ... and settles idle in map 175 — dispatch
  // scene lost. Movement to ARRIVED would need a post-dispatch unlock;
  // movement back to ENTRY-GAMEOVER/ENTRY-THROW means the resolve or the
  // system-bank mapping regressed.
  const res = unconResults.get(6);
  assert.equal(res.status, 'ENTRY-NAVIGATED', `ending-6: ${res.status} — ${res.detail}`);
  assert.match(res.detail, /entry transitioned 23 -> 175 \(op80\); route dispatch scene lost/);
  assert.match(res.detail, /op111\[6\] fired during entry \(pre-dispatch unlock, profile bit 1/);
  assert.equal(res.log?.gameovers, 1, 'ending-6 counts its single entry park');
  assert.equal(res.log?.gameoverResolves, 1, 'ending-6 counts its single entry resolve');
  assert.equal(res.entryDrain?.stopped ?? null, 'idle', 'ending-6 entry settles idle in map 175');
});

test('rop4 replay: unconditional entries that navigate away (3/25)', () => {
  // Movement out of this group means a derivable return appeared (as ending
  // 17's did) or the entry hop itself changed shape — check derive.mjs first.
  // Ending-5 joined with the screen95 landing (its op95 entry wall in map
  // 19 chunk 0 drained, and the entry now rides the op80 hop 8 -> 175).
  const res5 = unconResults.get(5);
  assert.equal(res5.status, 'ENTRY-NAVIGATED', `ending-5: ${res5.status} — ${res5.detail}`);
  assert.match(res5.detail, /8 -> 175/);
  const res12 = unconResults.get(12);
  assert.equal(res12.status, 'ENTRY-NAVIGATED', `ending-12: ${res12.status} — ${res12.detail}`);
  assert.match(res12.detail, /51 -> 41/);
  const res30 = unconResults.get(30);
  assert.equal(res30.status, 'ENTRY-NAVIGATED', `ending-30: ${res30.status} — ${res30.detail}`);
  assert.match(res30.detail, /150 -> 151/);
});

test('rop4 replay: satisfiable routes whose recorded satisfiers latch and arrive past the hold (11/11)', () => {
  // Movement out of this group means a satisfier stopped latching
  // (GATE-HELD/SATISFIER-FAILED) or the resolve regressed
  // (PARKED-GAMEOVER) — never silent.
  for (const n of [1, 2, 9, 11, 13, 14, 16, 17, 26, 29, 32]) {
    const res = satResults.get(n);
    if (n === 17) {
      assert.match(res.detail, /via scripted approach/, 'ending-17 walks its scripted return');
    } else {
      assert.match(res.detail, new RegExp(`op111\\[${n}\\] F\\d+@\\d+ unlocked (via .+ )?\\(profile bit 1\\)`));
    }
    checkArrived(n, res, { resolved: true });
    assert.ok((res.applied ?? []).length > 0, `ending-${n} records what it satisfied: ${res.detail}`);
    if (n === 9) {
      assert.equal(res.titleReturn, null, 'ending-9 ends at op42 save tail without titleReturn');
    } else {
      assert.equal(res.titleReturn?.type ?? null, 'titleReturn', `ending-${n} ends at op39 titleReturn`);
    }
  }
});

test('rop4 replay: no satisfiable route walls on loader entry (0/11)', () => {
  // Any ENTRY-THROW here means a loader opcode broke under a recorded
  // satisfier — the wall names itself, re-pin only from a fresh measurement.
  for (const n of [13, 26, 29, 32]) {
    const res = satResults.get(n);
    assert.notEqual(res.status, 'ENTRY-THROW', `ending-${n} still walled: ${res.detail}`);
  }
  assert.deepEqual(
    [...satResults.values()].filter((r) => r.status === 'ENTRY-THROW').length,
    0,
    'no satisfiable ENTRY-THROW remains',
  );
});

test('rop4 replay: ending-17 scripted return reaches its op111 site and unlocks (was ENTRY-NAVIGATED, then PARKED)', () => {
  // The fixed derive.mjs scripted return (78 -> 79) reaches op111[17] live,
  // and the mapped resolve releases the op26 hold one step before the site,
  // so the route unlocks instead of parking. Movement back to
  // ENTRY-NAVIGATED means the return broke; movement to PARKED-GAMEOVER
  // means the resolve regressed.
  const res = satResults.get(17);
  checkArrived(17, res, { resolved: true });
  assert.match(res.detail, /via scripted approach/);
  assert.ok((res.applied ?? []).length > 0, `ending-17 records what it satisfied: ${res.detail}`);
});

test('rop4 replay: headline tallies + stall limit never hit', () => {
  assert.equal(REPLAY_STALL_LIMIT, 9000);
  const count = (map, status) => [...map.values()].filter((r) => r.status === status).length;
  assert.deepEqual(
    [
      count(unconResults, 'ARRIVED'),
      count(unconResults, 'PARKED-GAMEOVER'),
      count(unconResults, 'ENTRY-THROW'),
      count(unconResults, 'ENTRY-NAVIGATED'),
      count(unconResults, 'ENTRY-TITLE-RETURN'),
      count(unconResults, 'ENTRY-GAMEOVER'),
    ],
    [20, 0, 0, 4, 1, 0],
    'unconditional 25 split',
  );
  assert.deepEqual(
    [count(satResults, 'ARRIVED'), count(satResults, 'PARKED-GAMEOVER'), count(satResults, 'ENTRY-THROW'), count(satResults, 'ENTRY-NAVIGATED')],
    [11, 0, 0, 0],
    'satisfiable 11 split',
  );
  for (const [n, res] of [...unconResults, ...satResults]) {
    assert.ok(!String(res.status).includes('STALL'), `ending-${n} hit the stall limit: ${res.detail}`);
    assert.ok((res.log?.ticks ?? 0) < REPLAY_STALL_LIMIT, `ending-${n} tick budget exceeded`);
    assert.ok(!['GATE-HELD', 'SATISFIER-FAILED', 'WRONG-CHUNK', 'SITE-MISMATCH', 'NO-ARRIVAL'].includes(res.status), `ending-${n}: ${res.status} — ${res.detail}`);
  }
});

test('rop4 replay: harness lands all six farside hops (294-298, 303), no single-map boundary', () => {
  // Lands the farside.md section 5 correction in the REPLAY harness instead
  // of one sibling test: the harness stages the whole 311-bank space
  // (freshReplaySession: scenes 0..171 plus every system bank at its
  // value-space id asset-172), so every op80 far side is staged by
  // construction and each hop must ARRIVE — exact mapId, idle wait, empty
  // queue, no pending map, no halt, transition + mapLoad effects present.
  // A test that merely stops throwing has not proven a hop landed, so every
  // target asserts arrival; 295 is not special-cased (all six share the one
  // mechanism). Routes per farside.md section 3. Movement out of this group
  // (any NOT-ARRIVED) means the multi-map staging regressed or a bank's
  // entry/dispatch shape changed — check farside.md section 3 first, then
  // the VM, never the pins.
  const blankLog = () => ({ ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0, gameoverResolves: 0, credits: 0, creditsResolves: 0 });
  const arrive = ({ label, loadValue, dispatch, armSwitch, fromValue, toValue }) => {
    const session = freshReplaySession(scenario);
    const log = blankLog();
    session.game.cursorType = 0;
    session.loadMap(loadValue);
    assert.equal(drainSession(session, log).stopped, 'idle', `${label}: entry settles idle`);
    if (armSwitch != null) setSwitchEvent(session.game, armSwitch, 1);
    if (dispatch != null) {
      assert.equal(session.dispatchEvent(255, dispatch), true, `${label}: C${dispatch} dispatches`);
    }
    assert.equal(drainSession(session, log).stopped, 'idle', `${label}: run settles idle past the hop`);
    assert.equal(session.mapId, toValue, `${label}: arrived at value ${toValue}`);
    assert.equal(session.wait, null, `${label}: far side settles idle (no park, no yield)`);
    assert.equal(session.funcQueue.length, 0, `${label}: no queued work remains`);
    assert.equal(session.pendingMapId, null, `${label}: no onward hop armed`);
    assert.equal(session.snapshot().error, null, `${label}: no halt anywhere on the path`);
    assert.ok(session.effects.some((e) => e.type === 'transition' && e.mapId === fromValue
      && e.targetMapId === toValue && e.via === 'op80'), `${label}: transition effect observed`);
    assert.ok(session.effects.some((e) => e.type === 'mapLoad'
      && e.targetMapId === toValue), `${label}: mapLoad consumed the pending map`);
  };
  // 294: bank-465 entry C0 is a bare F0 (auto-hops on load, no dispatch).
  arrive({ label: '294', loadValue: 293, dispatch: null, fromValue: 293, toValue: 294 });
  // 295: bank 466 at 294, cursor 0 misses the C6 arm-0 c2[1], C6 -> F13.
  arrive({ label: '295', loadValue: 294, dispatch: 6, fromValue: 294, toValue: 295 });
  // 296: bank 469 at 297, C6 -> F18. The switch id is s16-LE 305 (0x0131)
  // from c3[49,1,...], NOT 49: arming the byte-read 49 demonstrably takes
  // the F17 -> 294 arm instead (pinned below), so 305 is the domain check
  // paired with this walk.
  arrive({ label: '296', loadValue: 297, dispatch: 6, armSwitch: 305, fromValue: 297, toValue: 296 });
  // 297: bank 470 at 298, C6 -> F10 (op50/51 prologue, op116[6,+1]).
  arrive({ label: '297', loadValue: 298, dispatch: 6, fromValue: 298, toValue: 297 });
  // 298: bank 467 at 295, C6 -> F23.
  arrive({ label: '298', loadValue: 295, dispatch: 6, fromValue: 295, toValue: 298 });
  // 303: bank 466 at 294, bare C3 runs F12 unguarded.
  arrive({ label: '303', loadValue: 294, dispatch: 3, fromValue: 294, toValue: 303 });
  // s16-trap counterfactual: arming 49 must take the 294 arm, proving the
  // 296 arrival above hangs on the s16 reading and not on staging luck.
  {
    const session = freshReplaySession(scenario);
    const log = blankLog();
    session.game.cursorType = 0;
    session.loadMap(297);
    assert.equal(drainSession(session, log).stopped, 'idle', '296-trap: entry settles idle');
    setSwitchEvent(session.game, 49, 1);
    assert.equal(session.dispatchEvent(255, 6), true, '296-trap: C6 dispatches');
    assert.equal(drainSession(session, log).stopped, 'idle', '296-trap: run settles idle');
    assert.equal(session.mapId, 294, '296-trap: byte-read arming lands the 294 arm, not 296');
    assert.ok(session.effects.some((e) => e.type === 'transition' && e.mapId === 297
      && e.targetMapId === 294 && e.via === 'op80'), '296-trap: F17 -> 294 transition observed');
  }
});
});

// --- tests/rop4-routecsv.test.js ---
await __suiteDescribe("rop4-routecsv", async () => {
/** RoP4 route-CSV columns (switch/value/condA/condB) — readers, not bytes.
 *
 * The route corpus round-trips these columns byte-identically, which proves
 * byte consumption, not meaning. Meaning is decided by the READER:
 *   - `switch` (native T[3..5]) is read by DrawPostRouteSelect @0x82420
 *     (`ldrb r7,[r3,#3]`, r3 = row + GetCurSel) into GrpMgr::DrawImageClip
 *     geometry — presentation, no bank write.
 *   - `value` (native T[6..8]) is read by DrawPostRouteSelect @0x82478
 *     (`ldrb lr,[lr,#6]`, lr = row + cursor) into DrawImageClip — presentation.
 *   - `condA` (native T[9..11]) is read by ChangeSelRouteSel @0x82CE8
 *     (`ldrsb r0,[r7,#9]`, r7 = row + cursor), +0x1E4, into GrpMgr::LoadGbm
 *     @0x9EAD8; the graphic handle parks at [evmgr+#0x27C] and is freed by
 *     FreeRouteSelect @0x81B80-81C0C — presentation, no bank write.
 *   - `condB` (native T[12..14]) is read TWICE: DrawPreRouteSelect @0x8289C
 *     (`ldrsb r3,[r6,#0xC]`, r6 = row + cursor) indexes a 12B-stride color
 *     table into EFont::SetColor @0x7BFFC, and ChangeSelRouteSel @0x82C8C
 *     (`ldrsb r1,[r8,#0xC]`) feeds GetShowTitleMotion @0x7E7FC (writes
 *     +0x1D0/+0x18C only) with the motion id parked at +0x2C9 — presentation.
 * A whole-sweep over 0x86000-0x8C800 + 0x8AF00-0x8B000 shows no cond body and
 * no non-route op body touches any route cell (+0x26C/+0x26D/+0x270/+0x27C/
 * +0x2C8..+0x2CD/+0x1D8/+0x1D0): only the route functions, the TickEvent
 * latch-0x29 answer read @0x89400, state checks, and constructors. Under the
 * reader rule all four columns are EFFECTS (presentation params), not state.
 * The recon labels invert: switch# 9..14 is not an event-switch id, value
 * {0,20,40} is not a value bank, condA/condB (equal in 28/29 branches) are
 * not conditions — no cond body can even address the route table.
 *
 * One-shot shape: the answer path is park-and-dispatch (respondRoute nulls
 * the latch and dispatches dst synchronously, exactly like the native
 * latch-0x29 arm @0x893F0-41C + FreeRouteSelect); sampling banks after the
 * drain shows nothing. Knowing these columns moves no replay tally: the port
 * dispatches dsts already and renders no route-menu art.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ROUTE_TABLE = path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json');
const DIST_FILE = path.join(ROOT, 'tests', 'fixtures', 'rop4-routecsv', 'distribution.json');
const READERS_FILE = path.join(ROOT, 'tests', 'fixtures', 'rop4-routecsv', 'readers.json');
const SCENARIO_FILE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');

/** Live branch k of a csvRaw row: csv[6k..6k+5], null iff entry[0] === -1. */
function branchOf(csvRaw, k) {
  const e = csvRaw.slice(6 * k, 6 * k + 6);
  return e[0] === -1 ? null : e;
}

test('rop4 routecsv: branch entries re-derive from csvRaw (29 live / 37 null / 22 rows)', () => {
  const { rows } = JSON.parse(fs.readFileSync(ROUTE_TABLE, 'utf8'));
  assert.equal(rows.length, 22);
  let live = 0;
  let nulls = 0;
  for (const r of rows) {
    assert.equal(r.csvRaw.length, 18);
    for (let k = 0; k < 3; k += 1) {
      const e = branchOf(r.csvRaw, k);
      if (e === null) { nulls += 1; continue; }
      live += 1;
      assert.ok(e[5] >= 1 && e[5] <= 8, `route ${r.id} branch ${k} dst ${e[5]} stays in cond events 1..8`);
    }
  }
  assert.equal(live, 29);
  assert.equal(nulls, 37);
});

test('rop4 routecsv: transpose T[3g+k] = csv[6k+g] holds for the four columns', () => {
  // Set_RouteSel @0x4E220: per route row, csv bytes [r1+2..7],[r1+8..13],
  // [r1+14..19] land at native offsets 0,3,6,9,12,15 x3 passes. g=1..4 are
  // switch/value/condA/condB; g=0 (optKind) and g=5 (dst) are the settled ends.
  const { rows } = JSON.parse(fs.readFileSync(ROUTE_TABLE, 'utf8'));
  for (const r of rows) {
    for (let g = 1; g <= 4; g += 1) {
      for (let k = 0; k < 3; k += 1) {
        assert.equal(
          r.nativeRow[3 * g + k], r.csvRaw[6 * k + g],
          `route ${r.id} col ${g} branch ${k}: native T[${3 * g + k}] !== csv[${6 * k + g}]`,
        );
      }
    }
  }
});

test('rop4 routecsv: value distribution pins (measure first, then name)', () => {
  const { rows } = JSON.parse(fs.readFileSync(ROUTE_TABLE, 'utf8'));
  const dist = { optKind: {}, switch: {}, value: {}, condA: {}, condB: {}, dst: {} };
  for (const r of rows) {
    for (let k = 0; k < 3; k += 1) {
      const e = branchOf(r.csvRaw, k);
      if (e === null) continue;
      const [t, s, v, a, b, d] = e;
      for (const [key, val] of [['optKind', t], ['switch', s], ['value', v], ['condA', a], ['condB', b], ['dst', d]]) {
        dist[key][val] = (dist[key][val] ?? 0) + 1;
      }
    }
  }
  const pinned = JSON.parse(fs.readFileSync(DIST_FILE, 'utf8'));
  assert.deepEqual(dist, pinned.counts, 'distribution drifted — re-measure before theorising');
  // Fingerprint, not names: value takes exactly 3 values (a switch/value bank
  // never looks like this); switch# spans 9..14 (event-switch ids gate in the
  // hundreds — disjoint namespaces, the recon label inverts).
  assert.deepEqual(Object.keys(dist.value).map(Number).sort((x, y) => x - y), [0, 20, 40]);
  assert.deepEqual(Object.keys(dist.switch).map(Number).sort((x, y) => x - y), [9, 10, 11, 12, 14]);
  // condA/condB are near-identical (28/29 equal, single divergence row 9:
  // 24/25): a real condition pair would vary independently. The name says
  // "condition"; the domain says paired presentation params.
  let equal = 0;
  const divergent = [];
  for (const r of rows) {
    for (let k = 0; k < 3; k += 1) {
      const e = branchOf(r.csvRaw, k);
      if (e === null) continue;
      if (e[3] === e[4]) equal += 1;
      else divergent.push({ row: r.id, entry: k, condA: e[3], condB: e[4] });
    }
  }
  assert.equal(equal, pinned.equalCondACondBBranches);
  assert.deepEqual(divergent, pinned.divergentBranches);
});

test('rop4 routecsv: reader map shape — four effects, no state reader', () => {
  const readers = JSON.parse(fs.readFileSync(READERS_FILE, 'utf8'));
  assert.deepEqual(Object.keys(readers.columns).sort(), ['condA', 'condB', 'switch', 'value']);
  const cells = { switch: [3, 4, 5], value: [6, 7, 8], condA: [9, 10, 11], condB: [12, 13, 14] };
  for (const [col, want] of Object.entries(cells)) {
    const c = readers.columns[col];
    assert.deepEqual(c.nativeCells, want, `${col} native cells`);
    assert.equal(c.class, 'effect', `${col} must be filed effect, not state`);
    assert.match(c.reader, /@0x[0-9a-fA-F]{4}/, `${col} reader names a native address`);
    assert.match(c.downstream, /@0x[0-9a-fA-F]{4,}/, `${col} downstream names a native address`);
  }
  assert.match(readers.rule, /READER/i, 'reader rule cited');
});

function bankOf(sceneId) {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE, 'utf8')));
  return scenario.byScene.get(sceneId).strings;
}

function synthMap(id, funcHexes, condHexes, strings) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
    strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 routecsv: answering writes no bank — one-shot router, sampling after the drain shows nothing', () => {
  // Synth bank: F0 = op41[route 9] (chapter menu 9, count 1, dst [1]);
  // C1 = func ref 1; F1 = op80 -> 90. Route 9 branch 0 is csv [6,9,20,24,25,1]:
  // switch 9 / value 20 / condA 24 / condB 25 all live on the answered branch,
  // so a bank-writing reader of ANY of the four columns would fire here.
  const session = freshSession([synthMap(920, ['2909', '505a00'], ['00', '01'], bankOf(53))]);
  const snap = session.loadMap(920);
  assert.equal(snap.wait, 'route');
  assert.equal(session.route.count, 1);
  const before = JSON.stringify(session.game);
  const idle = session.respondRoute(0);
  assert.equal(idle.wait, null);
  assert.equal(session.route, null, 'the latch drains: sampling after shows nothing');
  assert.equal(session.pendingMapId, 90, 'dst dispatches (the router half)');
  assert.deepEqual(JSON.parse(JSON.stringify(session.game)), JSON.parse(before), 'answering writes no game bank');
  const result = session.effects.find((e) => e.type === 'routeResult');
  assert.deepEqual([result.index, result.eventId, result.trigger], [0, 1, 255]);
  assert.throws(() => session.respondRoute(0), /not waiting for route menu/, 'second answer throws: one-shot');
});
});

// --- tests/rop4-routepath.test.js ---
await __suiteDescribe("rop4-routepath", async () => {
/** RoP4 route-path verdict: map-28 route 0 is genuinely single-destination.
 *
 * The playthrough walk answered routeId 0 (1 bar, dsts [1]) with a real tap
 * and landed in map 1, which has no reachable exit. "1 bar" is a claim from
 * the route table whose columns were only mapped recently, and `count` is a
 * recon label like the ones that already inverted on this pack (SUC/FAIL,
 * QTE tags, condA/condB). This file re-derives the answer from the raw bytes
 * plus the committed readers — never from the port's parse:
 *
 * - route 0 csvRaw (content.json routeSelect[0].raw, fixture offset row 0):
 *   branch 0 [1,9,20,0,0,1], branches 1-2 optKind -1 with dsts 2,3 present.
 *   Count reads native T[0..2] = [1,-1,-1] (LoadRouteSelect @0x877E0-83C) =
 *   1. The answer commits row[15+cursor] with cursor clamped < maxsel
 *   (SetCurSel @0xAB6FC; DrawPostRouteSelect @0x8211C-54), so the phantom
 *   dsts 2,3 are unaddressable IN THE ORIGINAL — single-bar chrome is native
 *   too (UI comps 0x14/0x15 iff count > 1 @0x8794C-6C). One option is the
 *   answer; the path lies elsewhere.
 * - corpus audit: 29 rendered bars vs 66 non--1 dst bytes; 21 of 22 rows
 *   carry phantom dsts in optKind--1 branches; 0 routes render fewer bars
 *   than the native offers (byte-count 21, meaning-count 0).
 * - backward chain: 51 F6 bytes[100..106] = [109,62,26,111,12,...]
 *   (op26@102, op111[12]@103); sole op80 source is 46 F5 @105; six op80
 *   sources reach 46; none meets the live walk set {163,176,28,1}.
 * - map 1: arrival is genuine (28 C1 -> F1 op80[1]@87); exit is absent
 *   (F30 op80[22]@162 gated on event 39, sole writer F45@66 via C27 only;
 *   placement sweep is the sibling-owned tests/rop4-evtidx.test.js, read
 *   here, never duplicated).
 *   [p4-H8] RE-BUTTED LIVE: the byte facts stand, "absent" was the SCRIPT
 *   domain only. C27 is reached through the F44 QTE, whose F9 arm needs the
 *   item-3 USE via the inventory menu (re-tap USE arm @0xa11c4 -> @0x5f4d8)
 *   and whose item 4 comes from the merge recipe (@0xa4208, recipe 0 =
 *   1+2 -> 4); with the op47/op15 deselect cursor unlock restored
 *   (@0x9371c -> @0x5f0e4 -> @0x5f164) real input walks the door. See
 *   tests/rop4-audit-H8-reach.test.js + the playthrough lane.
 *
 * Static only: scenario + route fixtures + committed decoders. No VM, no
 * session, no browser. Never invents a bar, placement, or route option.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const OWN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routepath', 'route-path.json'), 'utf8'));
const ROUTE_TABLE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const SCENARIO = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));

function funcIns(sceneId, chunkId) {
  const rec = SCENARIO.byScene.get(sceneId);
  const ch = rec.functions.chunks.find((c) => c.id === chunkId);
  assert.ok(ch, `scene ${sceneId} F${chunkId} present`);
  return decodeRoP4Function(ch.hex, { mapId: sceneId, chunkId });
}

function op80Targets(sceneId, chunkId) {
  return funcIns(sceneId, chunkId)
    .filter((o) => o.opcode === 80)
    .map((o) => ({ off: o.offset, target: o.operands[0] | (o.operands[1] << 8) }));
}

test('rop4 routepath: route 0 raw bytes carry one live branch (fixture offset row 0)', () => {
  const served = CONTENT.routeSelect[0];
  assert.deepEqual(served.raw, OWN.route0.csvRaw, 'served raw bytes match the pin');
  assert.deepEqual(served.entries[0], [1, 9, 20, 0, 0, 1]);
  assert.deepEqual(served.entries.slice(1), [null, null]);
  const row = ROUTE_TABLE.rows[0];
  assert.deepEqual(row.csvRaw, OWN.route0.csvRaw);
  assert.deepEqual(row.nativeRow, OWN.route0.nativeRow);
  // Transpose check on the count column only: T[0..2] = csv optKind bytes.
  assert.deepEqual(row.nativeRow.slice(0, 3),
    [row.csvRaw[0], row.csvRaw[6], row.csvRaw[12]]);
  assert.deepEqual(row.nativeRow.slice(0, 3), [1, -1, -1]);
  assert.equal(row.count, 1);
  assert.deepEqual(row.dst, [1]);
});

test('rop4 routepath: scene-28 F0 parks route 0 and nothing else', () => {
  const ins = funcIns(28, 0);
  const parks = ins.filter((o) => o.opcode === 41);
  assert.equal(parks.length, 1, 'scene-28 F0 holds exactly one op41 site');
  assert.equal(parks[0].offset, 30, 'op41[0] tail offset');
  assert.deepEqual([...parks[0].operands], [0]);
});

test('rop4 routepath: phantom dsts are bytes, not options (21/22 rows, 0 meaning-fewer)', () => {
  let rendered = 0;
  let dstBytes = 0;
  let phantomRows = 0;
  for (const r of ROUTE_TABLE.rows) {
    rendered += r.count;
    const live = [15, 16, 17].filter((k) => r.nativeRow[k] !== -1).length;
    dstBytes += live;
    // Count = live optKind bytes; every row's dst bytes are all non--1.
    assert.equal(r.count,
      [0, 1, 2].filter((k) => r.nativeRow[k] !== -1).length,
      `route ${r.id}: count re-derived from T[0..2]`);
    if (r.count < live) phantomRows += 1;
  }
  assert.equal(rendered, OWN.answerDomainRenderedBars);
  assert.equal(rendered, 29);
  assert.equal(dstBytes, OWN.corpusBarAudit.totalNonNullDstBytes);
  assert.equal(dstBytes, 66);
  assert.equal(phantomRows, OWN.corpusBarAudit.phantomDstRows);
  assert.equal(phantomRows, 21);
  assert.equal(OWN.corpusBarAudit.meaningFewer, 0);
  // Route 0's phantoms point at scene-28 C2/C3 targets (maps 4,5) — the same
  // rooms routes 1/2 reach natively. Even addressed, they lead to sibling
  // dead ends, never toward 46.
  assert.deepEqual(op80Targets(28, 3), [{ off: 83, target: 4 }]);
  assert.deepEqual(op80Targets(28, 5), [{ off: 97, target: 5 }]);
});

test('rop4 routepath: road to 51 is 46 F5, byte-verified at both ends', () => {
  const f6 = SCENARIO.byScene.get(51).functions.chunks.find((c) => c.id === 6);
  assert.deepEqual([...Buffer.from(f6.hex, 'hex').subarray(100, 107)],
    OWN.backwardChain.site51F6.bytes100to106);
  const ins = decodeRoP4Function(f6.hex, { mapId: 51, chunkId: 6 });
  assert.deepEqual([ins.find((o) => o.offset === 102).opcode,
    [...ins.find((o) => o.offset === 102).operands]], [26, []]);
  assert.deepEqual([ins.find((o) => o.offset === 103).opcode,
    [...ins.find((o) => o.offset === 103).operands]], [111, [12]]);
  // Sole op80 source -> 51 corpus-wide is 46 F5 @105.
  const sources = [];
  for (const rec of [...SCENARIO.byScene.values(), ...SCENARIO.bySystem.values()]) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const o of nodes) {
        if (o.opcode === 80 && (o.operands[0] | (o.operands[1] << 8)) === 51) {
          sources.push([SCENARIO.byScene.has(rec.id) ? 'scene' : 'sys', rec.id, ch.id, o.offset]);
        }
      }
    }
  }
  assert.deepEqual(sources, [['scene', 46, 5, OWN.backwardChain.roadTo51.off]]);
});

test('rop4 routepath: six op80 sources reach 46; none meets the walk set', () => {
  const got = [];
  for (const rec of [...SCENARIO.byScene.values(), ...SCENARIO.bySystem.values()]) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const o of nodes) {
        if (o.opcode === 80 && (o.operands[0] | (o.operands[1] << 8)) === 46) {
          got.push(`${SCENARIO.byScene.has(rec.id) ? 'scene' : 'sys'}${rec.id} F${ch.id}@${o.offset}`);
        }
      }
    }
  }
  const want = OWN.backwardChain.inboundTo46.map((e) =>
    `${e.from.startsWith('sys') ? 'sys' : 'scene'}${e.from.replace('sys', '').replace('scene', '')}@${e.off}`);
  assert.deepEqual(got.sort(), want.sort());
  assert.equal(got.length, 6);
  // The walk set {163,176,28,1} dispatches no edge to 46 or its sources:
  // scene-28 op80 tails are exactly {1,4,5} (F1/F3/F5); scene-1 op80 funcs
  // are exactly {F0,F30} per the sibling gate pin; 163's live exit is F25
  // -> 176 (single op80 carrier on the walk).
  assert.deepEqual(op80Targets(28, 1), [{ off: 87, target: 1 }]);
  for (const fid of [0, 2, 4]) {
    const tails = op80Targets(28, fid);
    assert.equal(tails.length, 0, `scene-28 F${fid} (route park) carries no op80 tail`);
  }
});

test('rop4 routepath: map-1 arrival is genuine, exit is the pinned gate', () => {
  // Arrival: route 0 bar 0 dispatches event 1 -> scene-28 C1 -> F1 -> map 1.
  assert.deepEqual(op80Targets(28, 1), [{ off: 87, target: 1 }]);
  // Exit shape re-derived (placement sweep itself stays sibling-owned):
  // F30 ends op80[22,0]; F45 ends op112[39,0,1].
  assert.deepEqual(op80Targets(1, 30), [{ off: OWN.map1.exit.f30Op80.off, target: 22 }]);
  const f45 = funcIns(1, 45);
  const w39 = f45.filter((o) => o.opcode === 112
    && (o.operands[0] | (o.operands[1] << 8)) === 39);
  assert.equal(w39.length, 1, 'exactly one event-39 write in scene-1 F45');
  assert.equal(w39[0].offset, 66);
  assert.equal(OWN.map1.exit.verdict, 'legitimate arrival, one-way trip in the shipped game');
});

test('rop4 routepath: what would let the walk reach 46 (deliverable list)', () => {
  // Firing ANY one of these six edges with its gate satisfied puts the walk
  // on scene 46; from there scene-46 C4 -> F5 -> 51 is the road. Gates:
  // - 25 F29 / 39 F0 / 53 F0 / 61 F23: far-chain scenes outside the 63-scene
  //   restated closure — no mapped inbound edge from the walk set (UNKNOWN
  //   roots beyond the second hop; not invented here).
  // - 48 F4 @93: nearest static touch (scene 0 F1 -> 48, both closure-held)
  //   but needs scene-48 C4, which has no dispatcher on the map: mapfile 26
  //   is 10 B exact-EOF with zero placements, scene 48 holds no op41 and no
  //   op35[4] site (F6 op35[1], F7 op35[2] only).
  // - sys347 F2 @129: system-bank edge, gated on op74 state (unaudited).
  // None is reachable by real input from {163,176,28,1} today.
  const f4 = funcIns(48, 4);
  assert.ok(f4.some((o) => o.opcode === 80
    && (o.operands[0] | (o.operands[1] << 8)) === 46), '48 F4 still ends op80[46]');
  assert.ok(!funcIns(48, 4).some((o) => o.opcode === 41), 'no route park in 48 F4');
  const op35sites = [];
  for (const ch of SCENARIO.byScene.get(48).functions.chunks) {
    for (const o of decodeRoP4Function(ch.hex, { mapId: 48, chunkId: ch.id })) {
      if (o.opcode === 35) op35sites.push([ch.id, ...o.operands]);
    }
  }
  assert.deepEqual(op35sites, [[6, 1], [7, 2]], 'scene 48 op35 sites are [1] and [2]: no op35[4] dispatches C4');
});
});

// --- tests/rop4-save-host.test.js ---
await __suiteDescribe("rop4-save-host", async () => {
/** RoP4 save host transport (RoP4 job, own file only).
 *
 * Drives persistence end to end IN-PROCESS through the committed seams:
 * play a few steps on a live `RoP4GameSession`, save via
 * `src/packs/rop4/application/save.js` into injected storage, reload into a fresh
 * session from that storage, and assert the restored session is
 * byte-identical in the banks that matter (map, params, event, situ,
 * char, keyword, ending lanes). A save that loads but drifts is worse
 * than none — every lane assertion below is load-bearing.
 *
 * Native exclusion pin: select/buy/context lanes are run-only (no record
 * copy anywhere — `tests/rop4-save.test.js`), and the live `route` /
 * `rop4PendingGoto` are dispatch state `serialize()` drops. The transport
 * matches the native by refusing checkpoints that carry them and by
 * restoring the excluded lanes to fresh defaults, never to saved values.
 *
 * No image is opened anywhere (hard rule).
 */


function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    // The op-free chunk the greedy-2 suite drains to room idle.
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const session = new RoP4GameSession({
    maps: [synthMap(7), synthMap(9)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(7);
  assert.equal(session.snapshot().wait, null, 'synth entry rests room-idle');
  return session;
}

/** In-memory localStorage-like (the injected storage packs 2/3 use). */
function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

/** Play a few steps: one write per bank that matters. */
function playSteps(session) {
  setSwitchEvent(session.game, 16, 1); // event 1-bit LSB (cond 3 bank)
  setSwitchSitu4(session.game, 0, 1); // situ-A 1-bit LSB (cond 11 bank)
  setSwitchSituB4(session.game, 9, 1); // situ-B second arm (op119 bank)
  setSwitchChar4(session.game, 3, 2); // char-main 2-bit MSB (cond 1 bank)
  setSwitchCharMirror4(session.game, 3, 1); // char mirror (op110 1-gate)
  setSwitchKeyword4(session.game, 5, 1); // keyword 2-bit MSB (cond 7 bank)
  setSwitchProfile4(session.game, 7, 1); // profile 2-bit MSB (op117 bank, gd+0x2ce)
  setParamValue4(session.game, 1, 10); // param s8 cell (cond 8 bank)
  setParamValue4(session.game, 3, -4);
  // passChar s16 block (op40 bank, gd+0x16B8): signed cells, edges poked.
  session.game.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(0);
  session.game.passChar4[0] = -1;
  session.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1] = 0x1234;
  assert.equal(setSwitchEndOn(session.profile, 5, ROP4_ENDING_LAYOUT), true);
  assert.equal(setSwitchEndOn(session.profile, 39, ROP4_ENDING_LAYOUT), true);
  session.game.menuFlags4 = [1, 0, 0];
  session.game.menuByte4 = 1;
  session.game.saveByte4 = 5;
  session.game.showTitleBusy4 = 0xff;
  session.game.timerLatch4 = 42;
  // Run-only lanes the native never persists (must NOT survive a reload).
  setSwitchSelect4(session.game, 12, 1);
  session.game.buyItems = [1, 1];
  session.game.contextFlag = 9;
  session.game.contextByte = 7;
  session.route = { fake: 'live-dispatch' };
  session.rop4PendingGoto = { fake: 'pending-goto' };
}

test('rop4 save host: keys and formats follow the pack-4 storage namespace', () => {
  assert.equal(rop4RunKey(), 'roomofprey4.save.run');
  assert.equal(rop4ProfileKey(), 'roomofprey4.profile');
  assert.equal(ROP4_RUN_FORMAT, ROP4_PACK.storage.checkpointFormat);
  assert.equal(ROP4_PROFILE_FORMAT, ROP4_PACK.storage.profileFormat);
  assert.ok(!/roomofprey\.save\./.test(rop4RunKey()), 'never the RoP1 keys');
  assert.ok(!/roomofprey2\.save\./.test(rop4RunKey()), 'never the RoP2 keys');
  assert.ok(!/roomofprey3\.save\./.test(rop4RunKey()), 'never the RoP3 keys');
});

test('rop4 save host: empty slot reads empty, never throws', () => {
  const storage = memStorage();
  assert.equal(peekRoP4Run(storage), null);
  assert.equal(hasRoP4RunSave(storage), false);
});

test('rop4 save host: play -> save -> reload is byte-identical in every bank that matters', () => {
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  const before = live.exportRoP4Checkpoint();

  const { envelope, key } = saveRoP4Run(storage, live);
  // FIXED (save-slot build): the run API is the slot-0 view (native trio
  // isSaveAbleSlot @0xc84d8) — the save lands on `roomofprey4.save.slot0`
  // and the legacy `roomofprey4.save.run` key is dropped on the write (the
  // single key migrated as slot 0). Move BACK means: writing to rop4RunKey
  // again re-creates the one-slot collapse the save frame audit pinned.
  assert.equal(key, 'roomofprey4.save.slot0');
  assert.equal(envelope.format, ROP4_RUN_FORMAT);
  assert.equal(envelope.checkpoint.kind, ROP4_CHECKPOINT_KIND);
  assert.equal(hasRoP4RunSave(storage), true);
  // The envelope carries the VM export verbatim — no second codec, no
  // excluded lane smuggled in.
  for (const lane of ROP4_EXCLUDED_LANES) {
    assert.equal(envelope.checkpoint[lane], undefined, `excluded lane ${lane} not stored`);
  }
  // The formerly-missing lanes ride the envelope: passChar4 (op40 s16
  // block, gd+0x16B8) and profileBytes4 (op117 bank, gd+0x2ce) are
  // native-persisted, so the saved-lane list must name them.
  for (const lane of ['passChar4', 'profileBytes4']) {
    assert.ok(ROP4_SAVED_LANES.includes(lane), `saved lanes name ${lane}`);
    assert.ok(envelope.checkpoint[lane] !== undefined, `envelope carries ${lane}`);
  }

  // Reload into a FRESH session from storage bytes (JSON round trip, the
  // same bytes a page reload would read back).
  const reloaded = freshSession();
  const stored = loadRoP4Run(storage, reloaded);
  assert.ok(stored, 'load returns the stored checkpoint');
  const after = reloaded.exportRoP4Checkpoint();
  assert.equal(driftLineFor(before, after), 'drift: none');
  assert.deepEqual(diffRoP4Checkpoint(before, after), []);

  // Lane-by-lane pins (each bank named, none swallowed into a blob assert).
  assert.equal(after.mapId, 7, 'map lane identical');
  assert.deepEqual(after.paramBytes4, before.paramBytes4, 'params lane identical');
  assert.deepEqual(after.eventBytes, before.eventBytes, 'event lane identical');
  assert.deepEqual(after.situBytes4, before.situBytes4, 'situ lane identical');
  assert.deepEqual(after.situBBytes ?? after.situBBytes4, before.situBBytes ?? before.situBBytes4, 'situ-B lane identical');
  assert.deepEqual(after.charBytes4, before.charBytes4, 'char lane identical');
  assert.deepEqual(after.charMirrorBytes4, before.charMirrorBytes4, 'char-mirror lane identical');
  assert.deepEqual(after.keywordBytes4, before.keywordBytes4, 'keyword lane identical');
  assert.deepEqual(after.profileBytes4, before.profileBytes4, 'profile lane identical');
  assert.deepEqual(after.passChar4, before.passChar4, 'passChar s16 block identical');
  assert.equal(after.passChar4[0], -1, 'passChar signed cell survives');
  assert.equal(after.passChar4[after.passChar4.length - 1], 0x1234, 'passChar tail cell survives');
  assert.deepEqual(after.endings, before.endings, 'ending lane identical');
  assert.equal(getSwitchEnd({ endings: after.endings }, 5, ROP4_ENDING_LAYOUT), 1, 'ending 5 stays unlocked');
  assert.equal(getSwitchEnd({ endings: after.endings }, 39, ROP4_ENDING_LAYOUT), 1, 'ending 39 stays unlocked');
});

test('rop4 save host: native exclusions restore to fresh defaults, never to saved values', () => {
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  saveRoP4Run(storage, live);

  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  assert.deepEqual(reloaded.game.selectBytes4 ?? [], [], 'select bank is run-only: absent after load');
  assert.deepEqual(reloaded.game.buyItems, [0, 0], 'buy flags are FS-side: cleared after load');
  assert.equal(reloaded.game.contextFlag, 0, 'context flag not persisted');
  assert.equal(reloaded.game.contextByte, 0, 'context byte not persisted');
  assert.equal(reloaded.route, null, 'live route dropped (serialize() parity)');
  assert.equal(reloaded.rop4PendingGoto, null, 'pending goto dropped (serialize() parity)');
});

test('rop4 save host: refusing to save more than the native can reach', () => {
  const storage = memStorage();
  const live = freshSession();
  const smuggled = live.exportRoP4Checkpoint();
  smuggled.selectBytes4 = [0xff];
  const spy = { exportRoP4Checkpoint: () => smuggled };
  assert.throws(() => saveRoP4Run(storage, spy), /run-only/, 'excluded select lane rejected on the way out');
  assert.equal(hasRoP4RunSave(storage), false, 'rejected save stores nothing');
});

test('rop4 save host: corrupt and foreign envelopes fail closed with the live session untouched', () => {
  const storage = memStorage();
  const errors = [];
  const publish = (k, v) => errors.push([k, v]);
  const live = freshSession();
  playSteps(live);
  const pristine = JSON.stringify(live.exportRoP4Checkpoint());

  storage.setItem(rop4RunKey(), '{not json');
  assert.equal(loadRoP4Run(storage, live, { publish }), null, 'garbage JSON loads nothing');
  assert.deepEqual(JSON.stringify(live.exportRoP4Checkpoint()), pristine, 'live session untouched by garbage');

  storage.setItem(rop4RunKey(), JSON.stringify({ format: 'roomofprey2-native-save-v1', at: '00' }));
  assert.equal(peekRoP4Run(storage).ok, false, 'foreign pack envelope refused');
  assert.equal(loadRoP4Run(storage, live, { publish }), null, 'foreign pack envelope loads nothing');
  assert.deepEqual(JSON.stringify(live.exportRoP4Checkpoint()), pristine, 'live session untouched by foreign pack');
  assert.ok(errors.some(([k]) => k === 'rop4SaveError'), 'failures publish rop4SaveError');

  assert.equal(clearRoP4Run(storage, { publish }), true);
  assert.equal(hasRoP4RunSave(storage), false, 'cleared slot offers no Continue');
});

test('rop4 save host: profile round-trips the 11-byte 2-bit bank and merges bits-on-only', () => {
  const storage = memStorage();
  const live = freshSession();
  assert.equal(setSwitchEndOn(live.profile, 5, ROP4_ENDING_LAYOUT), true);
  assert.equal(saveRoP4Profile(storage, live), true);
  const back = loadRoP4Profile(storage);
  assert.equal(back.via, 'profile');
  assert.equal(back.endings.length, 11, 'native record width, not the shared 5-byte shape');
  assert.equal(getSwitchEnd({ endings: back.endings }, 5, ROP4_ENDING_LAYOUT), 1);

  // Loading an older snapshot never relocks: unlock 6 live, load the
  // stored (5-only) profile into the session, 6 stays on.
  assert.equal(setSwitchEndOn(live.profile, 6, ROP4_ENDING_LAYOUT), true);
  const added = live.importRoP4Profile({ version: 1, options: [...live.profile.options], endings: [...back.endings] });
  assert.deepEqual(added, [], 'nothing newly unlocked from the older snapshot');
  assert.equal(getSwitchEnd(live.getProfile(), 6, ROP4_ENDING_LAYOUT), 1, 'live unlock survives the older load');

  const fresh = loadRoP4Profile(memStorage());
  assert.equal(fresh.via, 'default', 'fresh device never throws');
  assert.equal(fresh.endings.length, 11);
});

test('rop4 save host: title Continue contract drives (2,12) then (1,2) from the stored run', async () => {
  const { createTitleFlow, enterGameFromSave } = await import("../../../src/packs/rop4/application/title-flow.js");
  const content = { endings: new Array(40).fill(0).map((_, i) => ({ title: `e${i}` })) };
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  saveRoP4Run(storage, live);
  assert.equal(hasRoP4RunSave(storage), true, 'Continue is offered only with a stored run');

  // The title flow's own Continue drive (save.md §6 minimal shape): the
  // host maps the stored checkpoint banks onto it, proving the contract
  // expresses everything the host needs (no titleflow edit required).
  const stored = peekRoP4Run(storage).envelope.checkpoint;
  const entered = enterGameFromSave({
    paramBytes: stored.paramBytes4.map((v) => v & 0xff),
    eventBytes: stored.eventBytes.length > 0 ? stored.eventBytes : new Array(0xa3).fill(0),
    situBytes: stored.situBytes4.length > 0 ? stored.situBytes4 : new Array(8).fill(0),
    endingBytes: stored.endings,
  });
  assert.deepEqual({ frame: entered.frame, sub: entered.sub }, { frame: 1, sub: 2 });
  assert.equal(entered.saveMode, 'load');

  const flow = createTitleFlow({ content });
  flow.boot();
  flow.tapTitle();
  flow.selectMenuEntry(0);
  const t = flow.gameStartButton(1, { saveExists: false });
  assert.deepEqual({ frame: t.verb, sub: t.frame }, { frame: 2, sub: 12 }, 'Continue opens NewLoad/load');
  const handoff = flow.newLoadSlot(1, { occupied: true, locked: false });
  assert.equal(handoff.saveMode, 'load');
  assert.deepEqual({ frame: handoff.frame, sub: handoff.sub }, { frame: 1, sub: 2 });
});

test('rop4 save host: fresh profile carries the native 11-byte option row (audio on)', async () => {
  const { ROP4_OPTION_DEFAULTS, ROP4_OPTION_COUNT, ROP4_OPTION_BGM_INDEX, ROP4_OPTION_SFX_INDEX } =
    await import("../../../src/packs/rop4/application/save.js");
  assert.equal(ROP4_OPTION_COUNT, 11, 'record 0xD bytes +0x00..0x0A (layout.json option.size 0x0D = 11 + 2 flags)');
  assert.deepEqual([...ROP4_OPTION_DEFAULTS], [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'FS_OptSetFirstValue @0x8e44c installs');
  const fresh = loadRoP4Profile(memStorage());
  assert.equal(fresh.via, 'default');
  assert.deepEqual(fresh.options, [...ROP4_OPTION_DEFAULTS], 'fresh device installs the native row, not the RoP1 5-shape');
  assert.equal(fresh.options[ROP4_OPTION_BGM_INDEX], 1);
  assert.equal(fresh.options[ROP4_OPTION_SFX_INDEX], 1);
});

test('rop4 save host: profile round-trips non-default audio bytes verbatim', async () => {
  const { ROP4_OPTION_DEFAULTS, sanitizeRoP4Options, rop4AudioBytesFromOptions } =
    await import("../../../src/packs/rop4/application/save.js");
  const storage = memStorage();
  const row = sanitizeRoP4Options([...ROP4_OPTION_DEFAULTS]);
  row[1] = 0;
  row[2] = 0;
  assert.deepEqual(rop4AudioBytesFromOptions(row), { bgm: 0, sfx: 0 });
  assert.equal(saveRoP4Profile(storage, { endings: new Array(11).fill(0), options: row }), true);
  const back = loadRoP4Profile(storage);
  assert.equal(back.via, 'profile');
  assert.deepEqual(back.options, row, 'muted audio bytes persist in the option satellite');
  assert.deepEqual(rop4AudioBytesFromOptions(back.options), { bgm: 0, sfx: 0 });
  assert.throws(() => sanitizeRoP4Options([1, 1, 1, 1, 1]), /11-byte/);
  assert.throws(() => sanitizeRoP4Options([...row.slice(0, 10), 256]), /u8/);
});

test('rop4 save host: run checkpoint carries no option lane (native exclusion matched)', () => {
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  const before = live.exportRoP4Checkpoint();
  assert.equal(before.options, undefined, 'slot save has no option lane: options ride the 0xD record, never SlotEvent/DGame');
  saveRoP4Run(storage, live);
  const stored = peekRoP4Run(storage).envelope.checkpoint;
  assert.equal(stored.options, undefined);
});

test('rop4 option host: boot owns the row, feeds the audio gates, survives save + reload', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { createRoP4Boot } = await import("../../../src/packs/rop4/adapters/boot.js");
  const { ROP4_OPTION_DEFAULTS } = await import("../../../src/packs/rop4/application/save.js");
  const ROOT = fileURLToPath(new URL('./', __TESTS_URL));
  const A4 = path.join(ROOT, '..', 'public', 'assets4');
  const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
  const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });

  // Fresh device: defaults stand, both gates open.
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: memStorage() });
  assert.deepEqual(boot.getOptions(), [...ROP4_OPTION_DEFAULTS]);
  assert.equal(boot.optionsVia, 'default');
  assert.deepEqual(boot.audioOptions, { bgm: 1, sfx: 1 });

  // Host write (the Option commit path): row stored AND gates fed.
  const muted = boot.toggleSoundOption('bgm');
  assert.equal(muted[1], 0, 'sound-row toggle writes record byte 1');
  assert.deepEqual(boot.audioOptions, { bgm: 0, sfx: 1 }, 'stored byte feeds the BGM gate in the same call');
  const [gated] = boot.audioHost.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(gated.action, 'none');
  assert.equal(gated.reason, 'muted-by-option', 'the feed reaches the descriptor, not just a stored byte');
  assert.throws(() => boot.toggleSoundOption('level'), /bgm.*sfx/);
  boot.setOptions([...ROP4_OPTION_DEFAULTS]);
  assert.deepEqual(boot.audioOptions, { bgm: 1, sfx: 1 });

  // Save the row through the host, reload it into a fresh boot from the
  // same storage bytes (the page-reload shape): the mute is still applied.
  const storage = memStorage();
  boot.toggleSoundOption('bgm');
  boot.toggleSoundOption('sfx');
  assert.equal(boot.saveOptionsProfile(storage), true);
  const reloaded = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage });
  assert.equal(reloaded.optionsVia, 'profile', 'stored row installs at boot (native LoadDataFile -> All_Setting path)');
  assert.deepEqual(reloaded.audioOptions, { bgm: 0, sfx: 0 });
  const [gatedBgm] = reloaded.audioHost.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  const [gatedSfx] = reloaded.audioHost.consumeEffects([
    { type: 'sound', mapId: 163, opcode: 109, operands: [0], soundId: 0x652, via: 'PlaySound' },
  ]);
  assert.equal(gatedBgm.reason, 'muted-by-option');
  assert.equal(gatedSfx.reason, 'muted-by-option', 'both lanes survive the reload');

  // Legacy-width rows never install: defaults stand, fail closed.
  const legacy = memStorage();
  legacy.setItem('roomofprey4.profile', JSON.stringify({
    format: 'roomofprey4-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: new Array(11).fill(0),
  }));
  const legacyBoot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: legacy });
  assert.equal(legacyBoot.optionsVia, 'default');
  assert.deepEqual(legacyBoot.audioOptions, { bgm: 1, sfx: 1 });
});
});

// --- tests/rop4-scenario.test.js ---
await __suiteDescribe("rop4-scenario", async () => {
/** GAME-PACK 4 (RoP4) scenario + 3-bank framing parity.
 *
 * Proves the pack-scoped RoP4 layer WITHOUT touching games 1/2/3:
 *  - the `[w0][w1][w2][map:4][cond][func][text]` framing (banks at offset 7,
 *    `Interpreter::open @0xa0e04` reading data[0..2], `Scripts::init @0xa04f4`
 *    + `Strings::init @0xa03e8`) holds on ALL 172 Band-B scenes and all 139
 *    Band-C system banks — every bank in the fixture carries exactEof with
 *    consumedBytes === byteLength;
 *  - the 121-opcode walk reaches exact EOF on 5320/5320 function chunks and
 *    the signed-ff cond walk on 3894/3894 condition chunks (native parity
 *    baseline `tests/fixtures/rop4-funcwidths/funcwidths.json`);
 *  - the scenario join maps 172 scenes (assetID = 172+scene) and 139 system
 *    banks (344..482; df436 degenerate-empty and df483 image-container are
 *    NOT banks and must stay out).
 * Reads only owned fixtures under `tests/fixtures/rop4-scenario/` and
 * `tests/fixtures/rop4-funcwidths/`.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

test('rop4 scenario: joins 172 scenes + 139 system banks through B/C asset ids', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  assert.equal(scenario.sceneCount, 172);
  assert.equal(scenario.systemBankCount, 139);
  assert.equal(scenario.byScene.size, 172);
  assert.equal(scenario.bySystem.size, 139);
  assert.equal(scenario.firstSceneId, 0);
  const first = scenario.byScene.get(0);
  assert.equal(first.assetId, SCENE_ASSET_BASE_ROP4);
  assert.deepEqual(first.header.widths, [1, 1, 1]);
  // Every bank framed exact-EOF at build time; the join re-asserts it.
  for (const [id, sc] of scenario.byScene) {
    assert.equal(sc.assetId, 172 + id, `scene ${id} asset id`);
    assert.equal(sc.exactEof, true, `scene ${id} exact EOF`);
    assert.equal(sc.consumedBytes, sc.byteLength, `scene ${id} fully consumed`);
    assert.ok(Array.isArray(sc.functions?.chunks), `scene ${id} has function chunks`);
    assert.ok(Array.isArray(sc.conditions?.chunks), `scene ${id} has condition chunks`);
    assert.ok(Array.isArray(sc.strings?.entries), `scene ${id} has text entries`);
  }
  // Width census (native per-bank u8/u16 length declarations): the only three
  // width triples in the shipped content.
  const census = new Map();
  for (const sc of scenario.byScene.values()) {
    const key = sc.header.widths.join(',');
    census.set(key, (census.get(key) ?? 0) + 1);
  }
  assert.deepEqual([...census.entries()].sort(), [['1,1,0', 4], ['1,1,1', 129], ['1,2,1', 39]]);
  // Map-record byte3 = A-band map file id (Objects::LoadObject data).
  const mapFiles = [...scenario.byScene.values()].map((sc) => sc.header.mapFile);
  assert.equal(Math.min(...mapFiles), 0);
  assert.equal(Math.max(...mapFiles), 163);
});

test('rop4 scenario: the 121-opcode walk reaches exact EOF on 5320/5320 chunks', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  let total = 0;
  let exact = 0;
  const failures = [];
  for (const record of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const walk = walkBankFunctions(record);
    total += walk.total;
    exact += walk.exact;
    for (const f of walk.failures) failures.push(f);
  }
  assert.equal(total, 5320, 'corpus function chunk count (3920 B + 1400 C)');
  assert.equal(exact, 5320, 'full-corpus exact-EOF walk, no per-chunk exemptions');
  assert.equal(failures.length, 0, 'no walk failures remain');
});

test('rop4 scenario: the signed-ff cond walk reaches exact EOF on 3894/3894 chunks', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  let total = 0;
  let exact = 0;
  const failures = [];
  for (const record of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const walk = walkBankConditions(record);
    total += walk.total;
    exact += walk.exact;
    for (const f of walk.failures) failures.push(f);
  }
  assert.equal(total, 3894, 'corpus condition chunk count (2867 B + 1027 C)');
  assert.equal(exact, 3894, 'full-corpus exact-EOF cond walk');
  assert.equal(failures.length, 0, 'no cond walk failures remain');
});

test('rop4 scenario: text banks are NUL-inclusive (16,701 strings)', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  let strings = 0;
  for (const record of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    strings += record.strings.entries.length;
    for (const entry of record.strings.entries) {
      assert.ok(entry.byteLength >= 1, 'text wire length covers the NUL');
      assert.equal(typeof entry.text, 'string');
    }
  }
  assert.equal(strings, 16701, 'B+C text chunk census');
});

test('rop4 scenario: asset-name helpers and unknown opcode halt', () => {
  assert.equal(sceneAssetName(0), 'df172_0');
  assert.equal(sceneAssetName(171), 'df343_0');
  assert.equal(systemAssetName(344), 'df344_0');
  assert.equal(backgroundAssetName(0), 'df484_0');
  // Shared-decoder contract since pack-1 audit J3 (`f976a3d`): an unknown
  // opcode decodes through the dispatcher's DEFAULT arm as a width-0
  // instruction (`opcode <= functionOpcodeMax ? widths[opcode] : 0`,
  // src/game/script.js `decodeFunctionChunk`) — it is the VM that fails
  // closed at interpretation. RoP4: bytes 0x79..0xfe are the native onFunction DEFAULT arm
  // (@0x8b000, a one-frame yield); byte 0xff is doScript's string-message arm (@0xa01b4) and stays a halt
  // that names the opcode.
  const ins = decodeRoP4Function('ff', { mapId: 0, chunkId: 0 });
  assert.equal(ins.length, 1);
  assert.equal(ins[0].opcode, 255);
  assert.equal(ins[0].offset, 0);
  const session = new RoP4GameSession({
    maps: [{
      id: 999, imageId: 0, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: 'ff' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  assert.throws(() => session.loadMap(999), /unsupported function opcode 255/);
});

test('rop4 scenario: malformed join fails loud, never silently boots another bank', () => {
  const json = loadFixture();
  assert.throws(() => loadRoP4Scenario({ format: 'nope' }), /unexpected scenario\.json/);
  const badCount = structuredClone(json);
  badCount.sceneCount = 171;
  assert.throws(() => loadRoP4Scenario(badCount), /count mismatch/);
  const badLink = structuredClone(json);
  badLink.scenes[0].assetId = 999;
  assert.throws(() => loadRoP4Scenario(badLink), /non-B-band asset/);
  const badEof = structuredClone(json);
  badEof.scenes[0].exactEof = false;
  assert.throws(() => loadRoP4Scenario(badEof), /not an exact-EOF bank/);
  const smuggled = structuredClone(json);
  smuggled.systemBanks.push({
    id: 483, assetId: 483, header: { widths: [1, 1, 1] },
    conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] }, byteLength: 1, consumedBytes: 1, exactEof: true,
  });
  assert.throws(() => loadRoP4Scenario(smuggled), /count mismatch|outside band C/);
});
});

// --- tests/rop4-select-slot-cell.test.js ---
await __suiteDescribe("rop4-select-slot-cell", async () => {
// Scripted item select (op15 select / op13) fills the Cursor's slot cell [+0x1a], the cell Inventory::SetInvenState
// (@0xa2b24) feeds to Menu::SetCurSel. Native chain: Cursor::ChangeItem @0x5f4d8 -> ChangeUseItem @0x93790 -> SetItemCursor
// @0x5f0e4 (`strh r6,[r4,#0x1a]` @0x5f128); op13 then runs Item::SetUseItemMode @0xa3f90 (slot := s8 [gd+0x1854] = -1).


const bag = () => ({ itemSlots: [5, 12, 7], useData: [-1, -1, -1], cursorType: 0, heroChar: 0, contextByte: 0 });

test('selectItem4 stores the first bag slot holding the id in the cursor slot cell', () => {
  const game = bag();
  assert.equal(selectItem4(game, 12).selected, true);
  const cells = createLiveInvCells(() => game).cursorCells;
  assert.equal(cells.type, 1);
  assert.equal(cells.item, 12);
  assert.equal(cells.slot, 1);
});

test('an unheld id writes nothing', () => {
  const game = bag();
  game.cursorSlot4 = 2;
  assert.equal(selectItem4(game, 99).selected, false);
  assert.equal(game.cursorSlot4, 2);
});

test('the cell tap path passes its own slot', () => {
  const game = bag();
  useItemSlot4(game, 2);
  assert.equal(game.cursorSlot4, 2);
});

test('op13 / op15 through the VM leave the slot cell as native (op15: bag index; op13: -1)', async () => {
  const { RoP4GameSession } = await import("../../../src/packs/rop4/application/vm.js");
  const { setSwitchPassChar4 } = await import("../../../src/packs/rop4/domain/state.js");
  const run = (funcHex, prep) => {
    const map = {
      id: 920, imageId: 0, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
      strings: { count: 0, entries: [] },
    };
    const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0 });
    s.loadMap(920);
    s.game.itemSlots = [5, 12, 7];
    prep?.(s);
    s.dispatchEvent(255, 1);
    return s.game;
  };
  assert.equal(run('0f010c').cursorSlot4, 1);
  const g13 = run('0d010c', (s) => setSwitchPassChar4(s.game, 1, 1));
  assert.equal(g13.useData[0], 12);
  assert.equal(g13.cursorSlot4, -1);
});
});

// --- tests/rop4-select-wiring.test.js ---
await __suiteDescribe("rop4-select-wiring", async () => {
/** Pack-4 select wiring: parametric origins + tap resolver that rejects.
 *
 *  Pins the NEW build (ROP4_SELECT_GEOMETRY + rop4SelectOrigin +
 *  resolveRoP4SelectSlot in src/render/rop4/dialogue.js, answered through
 *  the existing commitSelect4/releaseSelect4 verbs) against the committed
 *  decode (tests/rop4-selectrects.test.js + tests/rop4-graphics-metrics.test.js
 *  + tests/fixtures/rop4-select-wiring/select-wiring.json). No image is ever
 *  opened: addresses, immediates, ids and counts only.
 *  Run individually: `node --test tests/rop4-select-wiring.test.js`.
 *
 *  The load-bearing proof is the REJECTION half: the resolver returns -1
 *  for taps left of every origin, above the first band, below the last band
 *  and on band boundaries owned by the next slot — and THROWS (fail-closed,
 *  no verb) for missing W/H, unsupported ops and out-of-range slots. A gate
 *  nobody has seen reject anything is not known to be a gate.
 */


const ROOT = fileURLToPath(new URL('.', __TESTS_URL));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'fixtures', 'rop4-select-wiring', 'select-wiring.json'), 'utf8'));

/* ---------------- sentinel replaced by a parametric model ---------------- */
test('barRects sentinel is parametric, not a frozen rect', () => {
  assert.match(ROP4_DIALOGUE_UNKNOWN.barRects, /PARAMETRIC/, 'sentinel names the parametric model');
  assert.match(ROP4_DIALOGUE_UNKNOWN.barRects, /resolveRoP4SelectSlot/, 'sentinel points at the resolver');
  assert.doesNotMatch(ROP4_DIALOGUE_UNKNOWN.barRects, /not decoded/, 'old "immediates not decoded" claim is gone');
  const blob = JSON.stringify(ROP4_SELECT_GEOMETRY);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in the model');
  assert.ok(!/"y"\s*:\s*\d+/.test(blob), 'no absolute y pixel in the model');
  assert.ok(!/"w"\s*:/.test(blob) && !/"h"\s*:/.test(blob), 'no width/height in the model');
  assert.ok(Object.isFrozen(ROP4_SELECT_GEOMETRY) && Object.isFrozen(ROP4_SELECT_GEOMETRY.ops)
    && Object.isFrozen(ROP4_SELECT_GEOMETRY.xCentre106), 'model is frozen');
});

/* ---------------- immediates pinned against the fixture ---------------- */
test('geometry immediates match the committed decode', () => {
  assert.equal(ROP4_SELECT_GEOMETRY.pitch, FIX.immediates.pitch); // add r8,#0x1f @0x860ec
  assert.equal(ROP4_SELECT_GEOMETRY.xCentre104, FIX.immediates.xCentre104); // sub #0x3f @0x86098
  assert.deepEqual([...ROP4_SELECT_GEOMETRY.xCentre106], FIX.immediates.xCentre106); // @0x86154/@0x861d0/@0x861ac
  assert.equal(ROP4_SELECT_GEOMETRY.yBase106, FIX.immediates.yBase106); // add #0x3d @0x86118
  assert.equal(ROP4_SELECT_GEOMETRY.yBias104, FIX.immediates.yBias104); // -88 @0x85fe4/@0x85ff4
  assert.equal(ROP4_SELECT_GEOMETRY.yBiasOther, FIX.immediates.yBiasOther); // -57 @0x85fe8/@0x85ffc
  assert.deepEqual([...ROP4_SELECT_GEOMETRY.ops], [104, 105, 106, 107]);
  assert.equal(ROP4_SELECT_GEOMETRY.s6WidthSub, 40); // sub #0x28 @0xa7a60
});

/* ---------------- reduced origins at the port canvas ---------------- */
test('origins at 400x240 match the decoded formulas (evaluated vectors)', () => {
  const { W, H } = FIX.canvas;
  for (const [op, bars] of Object.entries(FIX.expected)) {
    for (const b of bars) {
      assert.deepEqual(
        { x: rop4SelectOrigin(Number(op), b.slot, W, H).x, y: rop4SelectOrigin(Number(op), b.slot, W, H).y },
        { x: b.x, y: b.y },
        `op${op} slot ${b.slot}`,
      );
    }
  }
  assert.deepEqual(
    { x: rop4SelectOrigin(104, 0, 400, 240).x, y: rop4SelectOrigin(104, 0, 400, 240).y },
    { x: 117, y: 152 }, 'handover spot: op104 slot 0',
  );
  assert.deepEqual(
    { x: rop4SelectOrigin(106, 2, 400, 240).x, y: rop4SelectOrigin(106, 2, 400, 240).y },
    { x: 123, y: 123 }, 'handover spot: op106 slot 2',
  );
});

test('every origin lands on the 400x240 canvas', () => {
  for (const op of ROP4_SELECT_GEOMETRY.ops) {
    for (let slot = 0; slot < ROP4_SELECT_BARS[op]; slot += 1) {
      const o = rop4SelectOrigin(op, slot, 400, 240);
      assert.ok(o.x >= 0 && o.x < 400 && o.y >= 0 && o.y < 240,
        `op${op} slot ${slot} origin (${o.x},${o.y}) on 400x240`);
      assert.ok(Object.isFrozen(o), 'origin is frozen');
    }
  }
});

test('origins are parametric in live W/H — never a baked coordinate', () => {
  // Same logical model at a different live size moves every origin.
  assert.equal(rop4SelectOrigin(104, 0, 320, 240).x, 77, 'cx=(320-40)>>1=140, 140-0x3f=77');
  assert.equal(rop4SelectOrigin(106, 0, 320, 240).x, 81, '140-0x3b=81');
  assert.equal(rop4SelectOrigin(104, 0, 400, 200).y, 112, 'H=200: 200-88=112');
  assert.equal(rop4SelectOrigin(105, 1, 400, 200).y, 174, 'H=200: 200-57+31=174');
});

/* ---------------- resolver HITS: origin, mid-band, right-unbounded ---------------- */
test('resolver hits the tapped band (op104, 400x240)', () => {
  // Bands: [152,183) [183,214) [214,245), x-gate 117.
  assert.equal(resolveRoP4SelectSlot(104, 117, 152, 400, 240), 0, 'origin hits');
  assert.equal(resolveRoP4SelectSlot(104, 200, 160, 400, 240), 0, 'mid-band, right of origin hits');
  assert.equal(resolveRoP4SelectSlot(104, 399, 182, 400, 240), 0, 'far right still hits (no width exists)');
  assert.equal(resolveRoP4SelectSlot(104, 150, 200, 400, 240), 1);
  assert.equal(resolveRoP4SelectSlot(104, 117, 239, 400, 240), 2, 'last band runs to canvas bottom');
  assert.equal(resolveRoP4SelectSlot(106, 121, 61, 400, 240), 0);
  assert.equal(resolveRoP4SelectSlot(106, 126, 100, 400, 240), 1);
  assert.equal(resolveRoP4SelectSlot(106, 123, 123, 400, 240), 2);
  assert.equal(resolveRoP4SelectSlot(107, 121, 70, 400, 240), 0);
  assert.equal(resolveRoP4SelectSlot(105, 117, 190, 400, 240), 0);
});

/* ---------------- resolver REJECTS: the gate proof ---------------- */
test('resolver rejects left-of-origin / above / below / boundary taps', () => {
  assert.equal(resolveRoP4SelectSlot(104, 116, 160, 400, 240), -1, 'one px left of origin rejects');
  assert.equal(resolveRoP4SelectSlot(104, 0, 160, 400, 240), -1, 'far left rejects');
  assert.equal(resolveRoP4SelectSlot(104, 200, 151, 400, 240), -1, 'one px above first band rejects');
  assert.equal(resolveRoP4SelectSlot(104, 200, 0, 400, 240), -1, 'far above rejects');
  assert.equal(resolveRoP4SelectSlot(106, 200, 60, 400, 240), -1, 'one px above op106 first band rejects');
  assert.equal(resolveRoP4SelectSlot(106, 200, 154, 400, 240), -1, 'below op106 last band ([123,154)) rejects');
  assert.equal(resolveRoP4SelectSlot(104, 150, 183, 400, 240), 1, 'shared boundary belongs to the next band');
  assert.equal(resolveRoP4SelectSlot(104, 150, 214, 400, 240), 2, 'shared boundary belongs to the next band');
  assert.equal(resolveRoP4SelectSlot(104, 200, 245, 400, 240), -1, 'past last band end rejects');
  assert.equal(resolveRoP4SelectSlot(104, NaN, 160, 400, 240), -1, 'non-finite tap rejects without throwing');
});

test('resolver fails closed on missing W/H (never bakes)', () => {
  for (const [W, H] of [[null, 240], [400, null], [0, 240], [400, 0], [NaN, 240], [-1, 240]]) {
    assert.throws(() => resolveRoP4SelectSlot(104, 150, 160, W, H), /no-live-size/, `W=${String(W)} H=${String(H)}`);
    assert.throws(() => rop4SelectOrigin(104, 0, W, H), /no-live-size/, `W=${String(W)} H=${String(H)}`);
  }
});

test('resolver fails closed on unsupported ops (exactly {104,105,106,107})', () => {
  for (const op of [0, 64, 87, 103, 108, 200]) {
    assert.throws(() => resolveRoP4SelectSlot(op, 150, 160, 400, 240), /unsupported op/, `op ${op}`);
    assert.throws(() => rop4SelectOrigin(op, 0, 400, 240), /unsupported op/, `op ${op}`);
  }
  // The old misread ("ops <= 106") would admit 103 here — it must not.
  assert.throws(() => resolveRoP4SelectSlot(103, 150, 160, 400, 240), /unsupported op/);
});

test('origins fail closed on out-of-range slots (SetCurSel @0xab6fc rejects)', () => {
  assert.throws(() => rop4SelectOrigin(104, 3, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(105, 2, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(106, 3, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(107, 2, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(104, -1, 400, 240), /out of range/);
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('wiring fixture records its refused unknowns and labels vectors as evaluated', () => {
  assert.ok(FIX.refused.length >= 4, 'refused list present');
  assert.match(FIX.note, /evaluated|live/i, 'vectors labeled as evaluated-at-live-inputs');
});
});

// --- tests/rop4-select.test.js ---
await __suiteDescribe("rop4-select", async () => {
/** GAME-PACK 4 (RoP4) select/choice tests: ops 104-107 (SetSelect @0x874e4).
 *
 * What this proves, all from the RoP4 guest (never ported from RoP2):
 *  - op identity per address: 104 = 3-bar choice, no question; 105 = 2-bar
 *    choice, no question; 106 = 3-bar choice + question body; 107 = 2-bar
 *    choice + question body (widths 5/4/7/6; sb/maxsel 3/2/3/2; question iff
 *    the `bls @0x876d8` SetTextBox path is taken, i.e. 106/107).
 *  - trailing operands are NOT per-option switch ids (RoP2's shape does not
 *    apply): the single trailing byte is the switch GROUP BASE; answers
 *    latch `(base<<2)+index := 1` (SetSelectOkKey @0x85990) and cond 10
 *    tests `(base<<2)+index == 1` (@0x8bd78-8a8). Evidence: 38/38 tested
 *    corpus groups equal 4x their site's last byte; middle trailing bytes
 *    are consecutive scene-string ids (option text), e.g. scene-48 strings
 *    0..3 read as one question + three options verbatim.
 *  - wait model from RoP4's own guest: StopSkip @0x7e72c clears fast-forward
 *    on entry, TickMovie case @0x86f68 holds while IsSelectPopup @0x7e914 —
 *    the port parks the shared `select` wait until the host answers. Timer
 *    byte 0 is UNSIGNED seconds with 0 = untimed (corpus domain {0,10,20});
 *    the park has no clock, so ticks never release it: the countdown and
 *    its expiry belong to the choice box (select4.js; an untouched box never
 *    runs out, a highlighted one answers its bar, tests/rop4-select-timer*.test.js),
 *    whose answer reaches the VM like a tap (commitSelect4 + releaseSelect4).
 *  - a REAL choice end to end over real corpus bytes (scene-53 F12 select +
 *    scene-86-C1-grammar cond): answer 0/1 dispatches different chunks with
 *    different bank strings; answer 2 (the untested last slot) dispatches
 *    nothing — the branch the answer implies, observably taken.
 * All four ops have corpus sites (5/11/5/35), so every layout is
 * regression-tested from data. Anything unimplemented still halts with its
 * native case address.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const proofFile = fileURLToPath(new URL('./fixtures/rop4-select/select-proof.json', __TESTS_URL));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

/** Real scene bank reused whole (established textUnitMap pattern). */
function bankOf(sceneId) {
  const scenario = loadRoP4Scenario(loadFixture());
  return scenario.byScene.get(sceneId).strings;
}

/** Synthetic map: funcs/conds supplied as hex, strings supplied whole. */
function synthMap(id, funcHexes, condHexes, strings) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
    strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Byte-exact bank proof (same bar as the dialogue tests: strict CP949). */
function decodeBankEntryExact(entry) {
  const bytes = Uint8Array.from(Buffer.from(entry.hex, 'hex'));
  const nul = bytes.indexOf(0);
  assert.equal(nul, bytes.length - 1, `string ${entry.id}: NUL-terminated, no interior NUL`);
  const decoded = new TextDecoder('euc-kr', { fatal: true }).decode(bytes.subarray(0, nul));
  assert.equal(decoded, entry.text, `string ${entry.id}: served text is the strict CP949 decode`);
  return decoded;
}

test('rop4 select routes: 104-107 run from the shared SetSelect case @0x8b420', () => {
  for (const op of [104, 105, 106, 107]) {
    const route = ROP4_FUNCTION_ROUTES[op];
    assert.equal(route.addr, 0x8b420, `op${op} shares the SetSelect case`);
    assert.equal(route.route, 'run', `op${op} runs`);
  }
  assert.equal(ROP4_SELECT_SWITCH_GUARD, 0x190);
  // Widths the script-core job proved twice (flag arithmetic + corpus walk).
  assert.deepEqual(
    [104, 105, 106, 107].map((op) => FUNCTION_WIDTHS_ROP4[op]),
    [5, 4, 7, 6],
  );
});

test('rop4 select fingerprint: exact operand domains over all 56 corpus sites', () => {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const all = [...raw.scenes, ...(raw.systemBanks || [])];
  const sites = [];
  for (const s of all) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[op];
        const ops = [...b.subarray(i, i + n)];
        i += n;
        if (op >= 104 && op <= 107) sites.push({ scene: s.id, chunk: c.id, op, ops });
      }
    }
  }
  assert.equal(sites.length, 56);
  const byOp = (o) => sites.filter((s) => s.op === o);
  assert.deepEqual([104, 105, 106, 107].map(byOp).map((l) => l.length), [5, 11, 5, 35]);
  // Timer byte (operand 0): unsigned seconds, 0 = untimed. Domain {0,10,20}:
  // never signed, never 128..255 — RoP2's rule is not ported.
  for (const s of sites) {
    assert.ok([0, 10, 20].includes(s.ops[0]), `op${s.op} scene${s.scene} timer ${s.ops[0]}`);
  }
  // 104 [T,A,B,C,D]: 3 options are consecutive text ids; D is the group base.
  assert.deepEqual(byOp(104).map((s) => s.ops[0]), [10, 10, 10, 10, 10]);
  for (const s of byOp(104)) {
    assert.deepEqual([s.ops[2], s.ops[3]], [s.ops[1] + 1, s.ops[1] + 2]);
  }
  assert.deepEqual(byOp(104).map((s) => s.ops[4]).sort((a, b) => a - b), [15, 17, 23, 24, 25]);
  // 105 [T,A,B,C]: two option ids (not always consecutive: scene-86 F10 is
  // [10,145,150,16], F19 [10,237,230,20]); C is the group base.
  for (const s of byOp(105)) {
    assert.notEqual(s.ops[1], s.ops[2]);
  }
  // 106 [T,F,Q,A,B,C,D]: F in {0,1}; Q..C consecutive; D is the group base.
  for (const s of byOp(106)) {
    assert.ok([0, 1].includes(s.ops[1]), `op106 flag ${s.ops[1]}`);
    assert.deepEqual([s.ops[3], s.ops[4], s.ops[5]], [s.ops[2] + 1, s.ops[2] + 2, s.ops[2] + 3]);
  }
  assert.deepEqual(byOp(106).map((s) => s.ops[6]).sort((a, b) => a - b), [0, 3, 12, 27, 30]);
  // 107 [T,F,Q,A,B,C]: F in {0,1}; A/B are option ids (scene-53 F13 breaks
  // consecutiveness: [0,0,213,241,215,9]); C is the group base.
  for (const s of byOp(107)) {
    assert.ok([0, 1].includes(s.ops[1]), `op107 flag ${s.ops[1]}`);
    assert.notEqual(s.ops[3], s.ops[4]);
  }
  // The group base (last byte) lives in a small switch domain (max 55
  // corpus-wide) while option ids roam the string domain — the split the
  // group test below proves functionally (38 groups = 4x their last byte).
  for (const s of sites) {
    assert.ok(s.ops[s.ops.length - 1] <= 55, `op${s.op} scene${s.scene} base ${s.ops[s.ops.length - 1]}`);
  }
});

test('rop4 op107 open: parks select with question, options, timer and group base', () => {
  // Exact scene-53 F12 bytes: op107 [0,0,213,214,215,9].
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'select');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 1, length: 1 }]);
  const sel = session.select;
  assert.equal(sel.opcode, 107);
  assert.equal(sel.timerSec, 0);
  assert.equal(sel.groupBase, 9);
  assert.equal(sel.question.textId, 213);
  assert.deepEqual(sel.options.map((o) => o.textId), [214, 215]);
  // Answer slots are arithmetic from the ONE base byte — no trailing ids.
  assert.deepEqual(sel.options.map((o) => o.switchIndex), [36, 37]);
  const fx = session.effects.find((e) => e.type === 'select');
  assert.equal(fx.opcode, 107);
  assert.equal(fx.timerSec, 0);
  assert.equal(fx.question.textId, 213);
  // Options emit the byte-exact bank strings (independently re-decoded).
  const bank = bankOf(53);
  for (const o of sel.options) {
    const exact = decodeBankEntryExact(bank.entries.find((e) => e.id === o.textId));
    assert.equal(o.rawText, exact);
  }
  assert.equal(sel.question.rawText, decodeBankEntryExact(bank.entries.find((e) => e.id === 213)));
  // Tick stays parked: no frame-count auto-release exists for selects.
  session.tick();
  session.tick();
  assert.equal(session.snapshot().wait, 'select');
  // The select owns its body text: dialogue advance throws while it waits
  // (the wait-kind gate fires first, exactly as in the shared machine).
  assert.throws(() => session.advanceDialogue(), /not waiting for dialogue \(wait=select\)/);
});

test('rop4 op104/105/106 opens: bar counts, timers, bases from real bytes', () => {
  // op104 scene-86 F6 [10,122,123,124,15]: 3 bars, 10s timer, base 15.
  const s104 = freshSession([synthMap(901, ['680a7a7b7c0f'], ['00'], bankOf(86))]);
  assert.equal(s104.loadMap(901).wait, 'select');
  assert.deepEqual(s104.select.options.map((o) => o.textId), [122, 123, 124]);
  assert.deepEqual(s104.select.options.map((o) => o.switchIndex), [60, 61, 62]);
  assert.equal(s104.select.question, null);
  assert.equal(s104.select.timerSec, 10);
  assert.equal(s104.select.groupBase, 15);
  // op105 scene-86 F0 head [10,65,66,13]: 2 bars, 10s timer, base 13.
  const s105 = freshSession([synthMap(902, ['690a41420d'], ['00'], bankOf(86))]);
  assert.equal(s105.loadMap(902).wait, 'select');
  assert.deepEqual(s105.select.options.map((o) => o.textId), [65, 66]);
  assert.deepEqual(s105.select.options.map((o) => o.switchIndex), [52, 53]);
  assert.equal(s105.select.question, null);
  // op106 scene-48 F7 [0,0,0,1,2,3,3]: 3 bars + question 0, untimed, base 3.
  const s106 = freshSession([synthMap(903, ['6a00000001020303'], ['00'], bankOf(48))]);
  assert.equal(s106.loadMap(903).wait, 'select');
  assert.deepEqual(s106.select.options.map((o) => o.textId), [1, 2, 3]);
  assert.deepEqual(s106.select.options.map((o) => o.switchIndex), [12, 13, 14]);
  assert.equal(s106.select.question.textId, 0);
  assert.equal(s106.select.timerSec, 0);
  // The scene-48 bank reads as one question + three options verbatim.
  const bank48 = bankOf(48);
  assert.equal(bank48.entries.find((e) => e.id === 0).text, decodeBankEntryExact(bank48.entries.find((e) => e.id === 0)));
});

test('rop4 select open clears stale latches (MakeSelectedData @0x90a2c)', () => {
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  setSwitchSelect4(session.game, 37, 1); // stale latch inside group [36..39]
  setSwitchSelect4(session.game, 60, 1); // outside latch: untouched
  session.loadMap(900);
  assert.equal(getSwitchSelect4(session.game, 37), 2);
  assert.equal(getSwitchSelect4(session.game, 36), 0);
  assert.equal(getSwitchSelect4(session.game, 60), 1);
  const fx = session.effects.find((e) => e.type === 'select');
  assert.deepEqual(fx.cleared, [37]);
});

test('rop4 select stops fast-forward (StopSkip @0x7e72c)', () => {
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  session.setSkipEvent(true);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'select');
  assert.equal(session.skipping, false);
});

test('rop4 real choice: answer 0 takes chunk 1 with bank string 0', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const session = freshSession([synthMap(
    proof.entry.mapId,
    [proof.entry.selectChunkHex, proof.branches.answer0.funcHex, proof.branches.answer1.funcHex],
    ['00', proof.branches.condChunkHex],
    bankOf(53),
  )]);
  session.loadMap(proof.entry.mapId);
  const idle = session.respondSelect(0);
  assert.equal(idle.wait, null);
  assert.equal(getSwitchSelect4(session.game, proof.branches.answer0.switchIndex), 1);
  assert.equal(getSwitchSelect4(session.game, 37), 0);
  assert.equal(getSwitchSelect4(session.game, 38), 0);
  const result = session.effects.find((e) => e.type === 'selectResult');
  assert.deepEqual([result.index, result.switchIndex, result.latched], [0, 36, true]);
  // The C1 branch the answer implies: cond10(9,0) true -> func 1.
  session.dispatchEvent(255, 1);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.deepEqual(snap.queue, [{ id: 1, pc: 1, length: 1 }]);
  assert.equal(session.dialogue.textId, proof.branches.answer0.expectTextId);
  const bank = bankOf(53);
  assert.equal(
    session.dialogue.rawText,
    decodeBankEntryExact(bank.entries.find((e) => e.id === proof.branches.answer0.expectTextId)),
  );
});

test('rop4 real choice: answer 1 takes chunk 2 with bank string 1', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const session = freshSession([synthMap(
    proof.entry.mapId,
    [proof.entry.selectChunkHex, proof.branches.answer0.funcHex, proof.branches.answer1.funcHex],
    ['00', proof.branches.condChunkHex],
    bankOf(53),
  )]);
  session.loadMap(proof.entry.mapId);
  session.respondSelect(1);
  assert.equal(getSwitchSelect4(session.game, proof.branches.answer1.switchIndex), 1);
  assert.equal(getSwitchSelect4(session.game, 36), 0);
  // The C1 branch the answer implies: cond10(9,1) true -> func 2.
  session.dispatchEvent(255, 1);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.deepEqual(snap.queue, [{ id: 2, pc: 1, length: 1 }]);
  assert.equal(session.dialogue.textId, proof.branches.answer1.expectTextId);
  assert.notEqual(
    session.dialogue.textId,
    proof.branches.answer0.expectTextId,
    'the two answers take observably different branches',
  );
});

test('rop4 real choice: the reserved last slot is unreachable (SetCurSel @0xab6fc bound)', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const session = freshSession([synthMap(
    proof.entry.mapId,
    [proof.entry.selectChunkHex, proof.branches.answer0.funcHex, proof.branches.answer1.funcHex],
    ['00', proof.branches.condChunkHex],
    bankOf(53),
  )]);
  session.loadMap(proof.entry.mapId);
  // op107 builds 2 bars (cursor < maxsel 2): bar 2 rejects like the native
  // SetCurSel guard, so group slot 38 can never latch from play.
  assert.throws(() => session.respondSelect(2), /out of range for 2 options/);
  assert.equal(getSwitchSelect4(session.game, proof.branches.answer2.switchIndex), 0);
  assert.equal(session.snapshot().wait, 'select');
});

test('rop4 select groups: no cond-10 test ever addresses a reserved slot', async () => {
  const { parseRoP4ConditionChunk } = await import("../../../src/packs/rop4/domain/cond.js");
  const { ROP4_GEOMETRY } = await import("../../../src/packs/rop4/domain/opcode.js");
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const all = [...raw.scenes, ...(raw.systemBanks || [])];
  // Group base -> widest bar count among same-scene writers (3 for 104/106).
  const groups = new Map();
  for (const s of all) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[op];
        const ops = [...b.subarray(i, i + n)];
        i += n;
        if (op >= 104 && op <= 107) {
          const key = `${s.id}:${ops[ops.length - 1]}`;
          const bars = (op === 104 || op === 106) ? 3 : 2;
          groups.set(key, Math.max(groups.get(key) ?? 0, bars));
        }
      }
    }
  }
  assert.equal(groups.size, 38);
  const orphans = [];
  const overflows = [];
  for (const s of all) {
    const functionCount = s.functions.chunks.length;
    for (const c of s.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP4ConditionChunk(
          Buffer.from(c.hex, 'hex'), functionCount,
          { mapId: s.id, chunkId: c.id }, ROP4_GEOMETRY,
        );
      } catch { continue; }
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'cond' && node.code === 10) {
            const bars = groups.get(`${s.id}:${node.operands[0]}`);
            if (bars === undefined) orphans.push([s.id, c.id, node.operands[0], node.operands[1]]);
            else if (node.operands[1] > bars - 1) overflows.push([s.id, c.id, node.operands[0], node.operands[1]]);
          } else if (node.kind === 'branch') {
            node.branches.forEach(walk);
          }
        }
      };
      walk(nodes);
    }
  }
  // The single orphan is scene-7 C11's group 54: zero writers corpus-wide,
  // so it reads false under a fresh bank — a dead branch, not a missed base.
  assert.deepEqual(orphans, [[7, 11, 54, 1], [7, 11, 54, 0]]);
  assert.deepEqual(overflows, []);
});

test('rop4 select answers: two-phase begin/finish mirrors the native commit', () => {
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  session.loadMap(900);
  const liveId = session.select.id;
  session.beginSelectConfirm(1, liveId);
  // Committed but retained: the switch is latched, the wait still parks.
  assert.equal(getSwitchSelect4(session.game, 37), 1);
  assert.equal(session.snapshot().wait, 'select');
  assert.equal(session.select.confirmed, true);
  // A second confirm — valid index or not — rejects and preserves everything.
  assert.throws(() => session.beginSelectConfirm(0, liveId), /already confirmed/);
  assert.throws(() => session.respondSelect(0), /already confirmed/);
  assert.equal(getSwitchSelect4(session.game, 37), 1);
  assert.equal(session.snapshot().wait, 'select');
  const idle = session.finishSelectResume(liveId);
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.ok(session.effects.some((e) => e.type === 'selectResume'));
});

test('rop4 select answers fail closed: range, identity, and empty waits', () => {
  const session = freshSession([synthMap(902, ['690a41420d'], ['00'], bankOf(86))]);
  session.loadMap(902); // 2-bar op105: indices 0..1 only (SetCurSel @0xab6fc bound)
  assert.throws(() => session.respondSelect(2), /out of range for 2 options/);
  assert.throws(() => session.respondSelect(-1), /out of range for 2 options/);
  assert.equal(session.snapshot().wait, 'select');
  assert.throws(() => session.finishSelectResume('stale-id'), /stale choice id/);
  assert.throws(() => session.beginSelectConfirm(0, 'stale-id'), /stale choice id/);
  const fresh = freshSession([synthMap(906, ['11'], ['00'], bankOf(86))]);
  fresh.loadMap(906); // inert op17 drains to idle: no select waits anywhere
  assert.equal(fresh.snapshot().wait, null);
  assert.throws(() => fresh.respondSelect(0), /not waiting for selection/);
});

test('rop4 select guard: base 100 answers drop at the 0x190 bound, observably', () => {
  // op107 [0,0,100,101,102,100]: options read real strings 101/102/100, but the
  // group base 100 puts switches at 400..402, past SetSelectSwitch's guard.
  const session = freshSession([synthMap(904, ['6b000064656664'], ['00'], bankOf(53))]);
  assert.equal(session.loadMap(904).wait, 'select');
  assert.deepEqual(session.select.options.map((o) => o.textId), [101, 102]);
  const idle = session.respondSelect(0);
  assert.equal(idle.wait, null);
  const result = session.effects.find((e) => e.type === 'selectResult');
  assert.deepEqual([result.switchIndex, result.latched], [400, false]);
  assert.equal(getSwitchSelect4(session.game, 400), 0);
});

test('rop4 select bytes: unknown strings halt instead of showing neighbours', () => {
  // op105 [10,65,99,13]: the middle option id 99 is not served (the group
  // base 13 is served); the missing OPTION text halts. The base byte itself
  // is never a string read — it is switch-only.
  const bank = bankOf(86);
  const tiny = {
    count: 3,
    entries: bank.entries.filter((e) => [65, 66, 13].includes(e.id)),
  };
  const session = freshSession([synthMap(905, ['690a41630d'], ['00'], tiny)]);
  assert.throws(() => session.loadMap(905), /unknown string 99/);
});

/** Real scene-53 F12 rig (see the F12 tests below): full positional chunk
 * table with the F12 bytes at funcs[0]; entry '00'-false opens them. */
function realF12Session917() {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const rec = scenario.byScene.get(53);
  const F = (id) => rec.functions.chunks.find((c) => c.id === id).hex;
  const chunks = [];
  for (let id = 0; id < 14; id += 1) chunks.push({ id, hex: F(id) });
  chunks[0] = { id: 0, hex: F(12) };
  return freshSession([{
    id: 917, imageId: 0, doors: [],
    functions: { count: chunks.length, chunks },
    conditions: {
      count: 2,
      chunks: [
        { id: 0, hex: '00' },
        { id: 29, hex: rec.conditions.chunks.find((c) => c.id === 29).hex },
      ],
    },
    strings: rec.strings,
  }]);
}

/** Pump ticks + dialogue advances until a dialogue/showTitle/select park, idle, or halt. */
function pumpToDialogue(session) {
  for (let i = 0; i < 400; i += 1) {
    const snap = session.snapshot();
    const w = snap.wait;
    if (w === 'dialogue' || w === 'showTitle' || w === 'select' || w === 'route') return;
    if (w === null && snap.queue.length === 0) return;
    if (w === 'itemPopup') session.dismissItemPopup();
    else session.tick();
    if (session.error) return;
  }
}

test('rop4 real F12: scene-53 chunk-12 bytes open the op107 select', () => {
  // The wall job's deliverable: with op37 (@0x8b788) and op19 (@0x8b15c
  // slot @0x87ad0) landed, the REAL scene-53 F12 bytes
  // `107(0,0,213,214,215,9) 35(29)` run to the select wait. Scaffolding:
  // entry '00'-false lands on funcs[0] (which carries the F12 bytes); the
  // remaining slots carry the scene's real chunks positionally so the real
  // C29's function references resolve (C29 refs func 11 in one arm).
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const rec = scenario.byScene.get(53);
  const F = (id) => rec.functions.chunks.find((c) => c.id === id).hex;
  const chunks = [];
  for (let id = 0; id < 14; id += 1) chunks.push({ id, hex: F(id) });
  chunks[0] = { id: 0, hex: F(12) };
  const session = freshSession([{
    id: 917, imageId: 0, doors: [],
    functions: { count: chunks.length, chunks },
    conditions: {
      count: 2,
      chunks: [
        { id: 0, hex: '00' },
        { id: 29, hex: rec.conditions.chunks.find((c) => c.id === 29).hex },
      ],
    },
    strings: rec.strings,
  }]);
  assert.equal(session.loadMap(917).wait, 'select');
  assert.deepEqual(session.select.options.map((o) => o.textId), [214, 215]);
  assert.deepEqual(session.select.options.map((o) => o.switchIndex), [36, 37]);
  assert.equal(session.select.question.textId, 213);
  assert.equal(session.select.groupBase, 9);
});

test('rop4 real F12: answer 0 takes real F7 (dialogue string 157)', () => {
  const session = realF12Session917();
  session.loadMap(917);
  session.respondSelect(0);
  assert.equal(getSwitchSelect4(session.game, 36), 1);
  assert.equal(getSwitchSelect4(session.game, 37), 0);
  pumpToDialogue(session);
  // Real C29 routes group-9 answer 0 to F7 (not the synthetic proof's F1):
  // no halt anywhere on the path.
  assert.equal(session.error, null);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.equal(snap.queue[0].id, 7);
  assert.equal(session.dialogue.textId, 157);
  const bank = bankOf(53);
  assert.equal(
    session.dialogue.rawText,
    decodeBankEntryExact(bank.entries.find((e) => e.id === 157)),
  );
});

test('rop4 timed select park (P4-C14): no clock in the VM; the box expiry reaches it as an ordinary answer', () => {
  // scene 7 F7's real op107 [10, 1, 47, 48, 49, 53]: a painted 10 s countdown, group base 53
  const session = freshSession([synthMap(901, ['6b0a012f303135'], ['00'], bankOf(7))]);
  session.loadMap(901);
  assert.equal(session.wait, 'select');
  assert.deepEqual([session.select.timerSec, session.select.stimMode], [10, 1]);
  // a clock far past the limit releases nothing: an untouched box never runs out (STimerPause(1) @0x875d4 / @0x876fc) and the
  // expiry of a highlighted one is the box's own (DrawSTimer @0x85b10-@0x85b28)
  for (let i = 0; i < 40; i += 1) session.tick(1_000_000 + i * 1000);
  assert.equal(session.wait, 'select');
  assert.equal(session.effects.filter((e) => e.type === 'selectResult').length, 0);
  assert.throws(() => session.commitSelect4(-1, session.select.id), RangeError, 'nothing highlighted is never an answer');
  // the box's answer (SetSelectOkKey @0x85f10 -> the switchWrite sink, then CloseEvtPopup -> the closed sink)
  const committed = session.commitSelect4(1, session.select.id);
  assert.deepEqual([committed.index, committed.switchIndex, committed.latched], [1, (53 << 2) + 1, true]);
  session.releaseSelect4(committed.selectId);
  assert.notEqual(session.wait, 'select');
});

test('rop4 real F12: answer 1 takes real F9 (dialogue string 170)', () => {
  const session = realF12Session917();
  session.loadMap(917);
  session.respondSelect(1);
  assert.equal(getSwitchSelect4(session.game, 37), 1);
  assert.equal(getSwitchSelect4(session.game, 36), 0);
  pumpToDialogue(session);
  // Real C29 routes group-9 answer 1 to F9: a different chunk AND a
  // different bank string than answer 0 — the branch is observable.
  assert.equal(session.error, null);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.equal(snap.queue[0].id, 9);
  assert.equal(session.dialogue.textId, 170);
  assert.notEqual(session.dialogue.textId, 157, 'the two answers take observably different branches');
  const bank = bankOf(53);
  assert.equal(
    session.dialogue.rawText,
    decodeBankEntryExact(bank.entries.find((e) => e.id === 170)),
  );
});
});

// --- tests/rop4-switch.test.js ---
await __suiteDescribe("rop4-switch", async () => {
/** GAME-PACK 4 (RoP4) switch-bank tests: the bit-order audit + op110 + cond 1.
 *
 * What this proves, all re-derived from `libroomofprey4.arm32` for this port
 * (accessor bodies, never the shape):
 *  - the select job's flag does NOT hold: native `GetBitSwitch @0x8fefc`
 *    shifts `idx&7` (LSB-first, `rsb r3,r3,r2` with the non-negative bias 0)
 *    and `SetBitSwitch @0x8fea8`-sibling `@0x8ff2c` sets bit `idx&7` — the
 *    port's LSB `situBytes4` is already correct. The lock test below FAILS
 *    on an MSB packing and passes on LSB, so any future "fix" in the wrong
 *    direction breaks loudly here instead of silently flipping every situ
 *    read. The select bank stays 2-bit MSB-first (`@0x8fe70` shift
 *    `2*(3-(idx&3))`): a companion assertion pins that too.
 *  - op110 (SetSwitch number 0x6e -> `@0x87e30`, case `@0x8b3fc`): operands
 *    `[op0, op1, op2]` select char-switch id `s8(op1)` := `u8(op2)` in the
 *    gd+2 2-bit MSB bank (reader `@0x90244`, writer `@0x903c8` with the
 *    signed `<= 8` guard), mirrored to gd+0x50 (`@0x903ac`) iff the value is
 *    1 and the mirror is not already 1; already-equal reads skip the write
 *    (`beq @0x87d30`); op0 == 0 yields unconditionally (`mov r5,#0`) and
 *    TickMovie case 110 (`@0x870f0`) releases via DEFAULT `@0x86d30` — an
 *    exact one-frame `yield`. op0 != 0 (native DEFAULT `@0x8b000`, unaudited
 *    `+0x790` clear), ids above 8, and values above 3 halt fail-closed.
 *  - cond 1 (`charSwitchEq @0x8bc04`) reads op110's bank back (`@0x90244`,
 *    `u8(op1) == s8(field)`): the write->read round trip is proved over
 *    real op110 bytes. Zero corpus sites — synthetic only, said plainly.
 *  - DRIVEN OVER REAL SCENE-163 (HUB) DATA: the entry runs its
 *    op90/op108[stop]/op28[hero 1]/op110[0,1,1] head (char-switch 1 := 1
 *    latched + mirrored), yields one frame, releases into op16[5]'s
 *    5-frame delay, then halts naming op97 `@0x8b3fc`-sibling `@0x8b2fc`
 *    (SetScreenEffect family: slot 97 `@0x88070` sets the `+0x764` busy byte
 *    synchronously and TickMovie `@0x86f10` parks on it via the unaudited
 *    `@0x7e0e0` stepper — no stubbed release, the wall stands with its
 *    address named).
 *  - census (live from the fixture, tallies hard-coded): 168 op110 sites
 *    corpus-wide (scenes + system banks), operand domains op0 {0,1}, op1
 *    0..8, op2 0..2; the three op0 == 1 sites live in system bank 372.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const proofFile = fileURLToPath(new URL('./fixtures/rop4-switch/switch-proof.json', __TESTS_URL));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 switch routes: op110 runs from the SetSwitch case @0x8b3fc', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[110], 3);
  assert.equal(ROP4_FUNCTION_ROUTES[110].addr, 0x8b3fc);
  assert.equal(ROP4_FUNCTION_ROUTES[110].route, 'run');
  assert.equal(ROP4_CHAR_SWITCH_GUARD, 8);
});

test('rop4 situ packing: LSB-first lock (fails on MSB, passes on LSB)', () => {
  // Native `GetBitSwitch @0x8fefc`: byte `bank[idx>>3]`, shift `idx&7`
  // (for idx >= 0). An MSB packing would put id 0 at 0x80, id 1 at 0x40,
  // id 8 at byte 1's 0x80; LSB puts them at 0x01, 0x02, byte1 0x01.
  const session = freshSession([synthMap(700, '11')]);
  session.loadMap(700);
  const g = session.game;
  assert.deepEqual(g.situBytes4, []);
  setSwitchSitu4(g, 0, 1);
  assert.equal(g.situBytes4[0], 0x01);
  setSwitchSitu4(g, 1, 1);
  assert.equal(g.situBytes4[0], 0x03);
  setSwitchSitu4(g, 7, 1);
  assert.equal(g.situBytes4[0], 0x83);
  setSwitchSitu4(g, 8, 1);
  assert.equal(g.situBytes4[1], 0x01);
  assert.equal(g.situBytes4[0], 0x83);
  // Reads agree bit-exactly with the native byte/bit arithmetic.
  for (const id of [0, 1, 7, 8]) assert.equal(getSwitchSitu4(g, id), 1);
  for (const id of [2, 3, 4, 5, 6, 9]) assert.equal(getSwitchSitu4(g, id), 0);
  // Clearing restores the byte (writer `@0x8ff2c` bic path).
  setSwitchSitu4(g, 0, 0);
  assert.equal(g.situBytes4[0], 0x82);
  assert.equal(getSwitchSitu4(g, 0), 0);
  // Cond 11 reads the same bank (case @0x8bdb0 -> @0x90a88).
  const cond = (ops) => session.evaluateCondition(
    { code: 11, operands: Uint8Array.from(ops), offset: 0 }, 0,
  );
  assert.equal(cond([1]), true);
  assert.equal(cond([0]), false);
});

test('rop4 select packing: 2-bit MSB-first stays pinned', () => {
  // Native `Get2BitSwitch @0x8fe70`: byte `bank[idx>>2]`, shift
  // `2*(3-(idx&3))`. Guards the select fix against an LSB regression.
  const session = freshSession([synthMap(701, '11')]);
  session.loadMap(701);
  const g = session.game;
  setSwitchSelect4(g, 0, 1);
  assert.equal(g.selectBytes4[0], 0x40);
  setSwitchSelect4(g, 3, 1);
  assert.equal(g.selectBytes4[0], 0x41);
  setSwitchSelect4(g, 4, 2);
  assert.equal(g.selectBytes4[1], 0x80);
  assert.equal(getSwitchSelect4(g, 0), 1);
  assert.equal(getSwitchSelect4(g, 3), 1);
  assert.equal(getSwitchSelect4(g, 4), 2);
});

test('rop4 char bank: 2-bit MSB-first at gd+2 plus the gd+0x50 mirror', () => {
  // Same `Get2BitSwitch @0x8fe70` shape as select, via `@0x90244/@0x90260`.
  const session = freshSession([synthMap(702, '11')]);
  session.loadMap(702);
  const g = session.game;
  setSwitchChar4(g, 1, 1);
  assert.equal(g.charBytes4[0], 0x10);
  assert.equal(getSwitchChar4(g, 1), 1);
  assert.equal(getSwitchCharMirror4(g, 1), 0);
  assert.equal(ROP4_CHAR_SWITCH_GUARD, 8);
  assert.throws(() => setSwitchChar4(g, 9, 1), /above the native <= 8 writer guard/);
  assert.throws(() => setSwitchChar4(g, 1, 4), /outside 0..3/);
});

test('rop4 op110: [0,1,1] latches char-switch 1 := 1 with mirror, then yields', () => {
  const session = freshSession([synthMap(710, '6e000101')]);
  const snap = session.loadMap(710);
  assert.equal(snap.wait, 'yield');
  assert.equal(getSwitchChar4(session.game, 1), 1);
  assert.equal(getSwitchCharMirror4(session.game, 1), 1);
  const fx = session.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual(
    [fx.id, fx.value, fx.before, fx.wrote, fx.mirrored],
    [1, 1, 0, true, true],
  );
  assert.equal(fx.via, 'SetSwitch6e');
  // TickMovie case 110 (@0x870f0, op0 != 1) releases via DEFAULT @0x86d30.
  const idle = session.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
});

test('rop4 op110: already-equal reads skip the write (beq @0x87d30)', () => {
  const session = freshSession([synthMap(711, '6e000101')]);
  setSwitchChar4(session.game, 1, 1);
  session.loadMap(711);
  const fx = session.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual([fx.before, fx.wrote, fx.mirrored], [1, false, false]);
  assert.equal(session.snapshot().wait, 'yield');
  session.tick();
});

test('rop4 op110: mirror skipped when already 1, taken for other values', () => {
  // Value 2 writes the bank but never mirrors (mirror is value-1-only).
  const two = freshSession([synthMap(712, '6e000102')]);
  two.loadMap(712);
  assert.equal(getSwitchChar4(two.game, 1), 2);
  assert.equal(getSwitchCharMirror4(two.game, 1), 0);
  const fx2 = two.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual([fx2.wrote, fx2.mirrored], [true, false]);
  two.tick();
  // Value 0 clears a latched field, mirror untouched.
  const clear = freshSession([synthMap(713, '6e000100')]);
  setSwitchChar4(clear.game, 1, 1);
  clear.loadMap(713);
  assert.equal(getSwitchChar4(clear.game, 1), 0);
  assert.deepEqual(
    [clear.effects.find((e) => e.type === 'charSwitch').wrote,
      clear.effects.find((e) => e.type === 'charSwitch').mirrored],
    [true, false],
  );
  clear.tick();
});

test('rop4 op110 fail-closed: id guard and field width halt; flag 1 no longer halts (H1)', () => {
  // H1 `op110-flag1-halt` REFUTED the old DEFAULT-routing halt: the worker
  // @0x87e30 runs the SAME write for every token0; only the TAIL differs —
  // token0==1 && token2==1 -> StopSkip @0x87e84 + `b SetCollectPopup
  // @0x95d6c(r0=[g]+0xc0, r1=3, id)` @0x87e88 (the kind-3 card; the write
  // lands first), token0==1 && token2==0 releases with the write, and the
  // case epilogue @0x8b40c reads the flag (0 -> unconditional yield, !=0 ->
  // skip-flag read CONTINUE while skipping). The [evmgr+#0x790] clear at
  // @0x8aff8 belongs to op32's slot — unreachable from here. Proof of the
  // flag-1 arms (write + popup park) lives in tests/rop4-audit-H1-vm.test.js.
  // s8(op1) > 8 never reaches Set2BitSwitch (@0x903c8 `ble` guard) — even
  // under flag 1 the guard still halts before any popup.
  assert.throws(() => freshSession([synthMap(720, '6e010901')]).loadMap(720), /outside the audited 0..8/);
  // Values above 3 would corrupt the neighbouring field (@0x8fea8 orr).
  assert.throws(() => freshSession([synthMap(722, '6e000104')]).loadMap(722), /outside the 2-bit field/);
  assert.throws(() => freshSession([synthMap(723, '6e010104')]).loadMap(723), /outside the 2-bit field/);
});

test('rop4 cond 1: charSwitchEq reads op110 bank back (zero corpus sites)', () => {
  const session = freshSession([synthMap(730, '6e000101')]);
  session.loadMap(730);
  const cond = (ops) => session.evaluateCondition(
    { code: 1, operands: Uint8Array.from(ops), offset: 0 }, 0,
  );
  assert.equal(cond([1, 1]), true);
  assert.equal(cond([1, 0]), false);
  assert.equal(cond([2, 1]), false);
  session.tick();
  // Negative s8 ids floor-map natively: halt, never a neighbour read.
  assert.throws(() => cond([255, 1]), /cond 1 char id -1 is negative/);
});

test('rop4 hub entry: scene-163 F0 latches char-switch 1 and runs on past the delay', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const scenario = loadScenario();
  const f0 = scenario.byScene.get(163).functions.chunks[0].hex;
  assert.equal(f0.slice(0, 28), proof.hub163.f0HeadHex);
  assert.equal(f0.slice(28, 50), proof.hub163.f0NextHex);
  const head = decodeRoP4Function(proof.hub163.f0HeadHex, {});
  assert.deepEqual(head.map((i) => i.opcode), [90, 108, 28, 110]);
  assert.deepEqual([...head[3].operands], [0, 1, 1]);
  const session = freshSession([sceneMap(scenario.byScene.get(163))]);
  const snap = session.loadMap(163);
  // The head ran: screen effect, BGM stop, hero 1 (+cond-9 mirror cell),
  // then op110 latched char-switch 1 := 1 with the gd+0x50 mirror.
  assert.equal(snap.wait, 'yield');
  assert.equal(session.mapId, 163);
  assert.equal(session.pendingMapId, null);
  assert.deepEqual(session.effects.map((e) => e.type),
    // [tick-fix] audit H10 (V2-A4): SetSituDraw @0x93e1c runs at scene load (ObjectAutoSet @0xa7ba0 -> CheckSituSwOn @0x935d4) before the function head - situDraw leads the entry effects
    ['situDraw', 'mapEnter', 'screenEffect', 'bgm', 'heroChar', 'charSwitch']);
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.equal(getSwitchChar4(session.game, 1), 1);
  assert.equal(getSwitchCharMirror4(session.game, 1), 1);
  // The one-frame yield releases into op16[5]'s counted delay ...
  const delayed = session.tick();
  assert.equal(delayed.wait, 'delay');
  assert.equal(session.delayTicks, 5);
  assert.equal(session.game.frameDelay4, 5);
  // ... which drains without error. op97 used to wall the entry here at
  // offset 16; its release is now the reversed ProcEvt countdown (see
  // tests/rop4-wait.test.js for the contract and the full hub drive). This
  // test owns the SWITCH half: the latch must survive the whole run, and
  // the entry must never wander into another map on its own.
  for (let i = 0; i < 8; i += 1) session.tick();
  assert.equal(session.error, null);
  assert.equal(session.mapId, 163);
  assert.equal(session.pendingMapId, null);
  assert.equal(getSwitchChar4(session.game, 1), 1);
  assert.equal(getSwitchCharMirror4(session.game, 1), 1);
  // Nothing on the entry path touches a second char id.
  for (let id = 0; id <= 8; id += 1) {
    if (id !== 1) assert.equal(getSwitchChar4(session.game, id), 0, `char id ${id} moved`);
  }
});

test('rop4 op110 census: 168 sites, domains op0 {0,1} / op1 0..8 / op2 0..2', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const sites = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[op];
        const ops = [...b.subarray(i, i + n)];
        i += n;
        if (op === 110) sites.push({ bank: s.id, chunk: c.id, ops });
      }
    }
  }
  assert.equal(sites.length, proof.op110Census.sites);
  assert.deepEqual([...new Set(sites.map((s) => s.ops[0]))].sort(), proof.op110Census.op0Domain);
  assert.deepEqual([...new Set(sites.map((s) => s.ops[1]))].sort((a, b) => a - b), proof.op110Census.op1Domain);
  assert.deepEqual([...new Set(sites.map((s) => s.ops[2]))].sort(), proof.op110Census.op2Domain);
  const flagged = sites.filter((s) => s.ops[0] === 1);
  assert.equal(flagged.length, proof.op110Census.flag1Sites.length);
});
});

// --- tests/rop4-wiring.test.js ---
await __suiteDescribe("rop4-wiring", async () => {
/** RoP4 pack wiring (RoP4): registry entry + module hand-offs, Node-side.
 *
 * Proves the pack-4 wiring WITHOUT a browser: the registry descriptor,
 * the title -> new-game -> funnel chain, the op34 minigame hand-off
 * contract, the op26/op111 ending-screen routing, and the connected
 * scene/dialogue/input call sites. Every live-VM gap (op43 unimplemented,
 * unstaged scene banks) is asserted as a named boundary, never faked
 * green. (op34/op38 were specified-not-driven here until greedy2 wired
 * them to the minigame host: now `run`, driven in rop4-greedy2.test.js.)
 *
 * Ownership: pack-4 wiring job. No RoP1/RoP2/RoP3 module under test.
 */


const root = fileURLToPath(new URL('../', __TESTS_URL));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', __TESTS_URL), 'utf8'));

// ---- 1. registry: pack 4 registered the way packs 1-3 are ----

test('rop4 registry: pack descriptor carries the proven native constants', () => {
  assert.equal(ROP4_PACK.id, 4);
  assert.equal(ROP4_PACK.slug, 'rop4');
  assert.equal(ROP4_PACK.playable, true);
  assert.equal(ROP4_PACK.orientation, 'landscape');
  assert.deepEqual({ ...ROP4_PACK.logical }, { width: 400, height: 240 });
  assert.equal(ROP4_PACK.dataBase, 'assets4/');
  assert.deepEqual([...ROP4_PACK.bootFiles], ['content.json', 'textbanks.json', 'audio.json']);
  assert.equal(ROP4_PACK.scenarioSource, 'rop4-scene-merged');
  assert.notEqual(ROP4_PACK.scenarioSource, ROP1_PACK.scenarioSource);
  assert.notEqual(ROP4_PACK.scenarioSource, ROP2_PACK.scenarioSource);
  assert.notEqual(ROP4_PACK.scenarioSource, ROP3_PACK.scenarioSource);
  assert.equal(ROP4_PACK.opcodes.functionWidths, FUNCTION_WIDTHS_ROP4);
  assert.equal(ROP4_PACK.opcodes.conditionWidths, CONDITION_WIDTHS_ROP4);
  assert.equal(ROP4_PACK.opcodes.functionOpcodeMax, FUNCTION_OPCODE_MAX_ROP4);
  assert.equal(ROP4_PACK.opcodes.conditionCodeMax, CONDITION_CODE_MAX_ROP4);
  assert.equal(ROP4_PACK.opcodes.functionWidths.length, 121);
  assert.equal(ROP4_PACK.opcodes.conditionWidths.length, 19);
  assert.equal(ROP4_PACK.opcodes.branchCountSigned, true);
  assert.equal(ROP4_PACK.opcodes.nulInclusiveStrings, true);
  assert.deepEqual({ ...ROP4_PACK.endings }, { count: 40, bankBytes: 11, maxId: 39 });
  assert.equal(ROP4_PACK.minigames.maxId, 10);
  assert.equal(ROP4_PACK.minigames.count, 11);
  assert.equal(ROP4_PACK.storage.profileKey, 'roomofprey4.profile');
  assert.equal(ROP4_PACK.hud, null);
});

test('rop4 registry: series order resolves game 4 to the playable pack', () => {
  // The series selector lists 검은방 1..6 (entries 5/6 added with the front
  // door, src/entry.js); pack 4 keeps index 3 and stays the same descriptor.
  assert.deepEqual([...SERIES_GAME_IDS], [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(SERIES_PACKS.map((pack) => pack.id), [1, 2, 3, 4, 5, 6]);
  assert.equal(SERIES_PACKS[3], ROP4_PACK);
  assert.equal(getGamePack(4), ROP4_PACK);
  assert.equal(getPackOrientation(ROP4_PACK), 'landscape');
  assert.equal(resolveGamePackFromSearch('?game=4'), ROP4_PACK);
  assert.deepEqual(parseGameSelection('?game=4'), { gameId: 4, selector: false });
});

test('rop4 registry: packs 1-3 resolve exactly as before', () => {
  assert.equal(resolveGamePackFromSearch(''), ROP1_PACK);
  assert.equal(resolveGamePackFromSearch('?game=1'), ROP1_PACK);
  assert.equal(getGamePack(2), ROP2_PACK);
  assert.equal(getGamePack(3), ROP3_PACK);
  assert.equal(getPackOrientation(ROP1_PACK), 'portrait');
  assert.equal(getPackOrientation(ROP2_PACK), 'portrait');
  assert.equal(getPackOrientation(ROP3_PACK), 'portrait');
});

// ---- 2. title flow -> new game -> scene 0 -> funnel ----

test('rop4 wiring: title boot drives to the enterGame handoff', () => {
  const flow = createTitleFlow({ content });
  const boot = flow.boot();
  assert.equal(boot.frame, 1);
  const splash = flow.tapTitle();
  assert.equal(splash.frame, 0);
  const menu = flow.selectMenuEntry(0, { savePresent: false });
  assert.equal(menu.frame, 10);
  const gameStart = flow.gameStartButton(0, { saveExists: false });
  assert.equal(gameStart.frame, 11);
  const handoff = flow.newLoadSlot(0, { occupied: false });
  assert.equal(handoff.kind, 'enterGame');
  assert.equal(handoff.sub, 2);
  assert.equal(handoff.screen, 'GameFrame');
  assert.equal(handoff.saveMode, 'new');
  assert.equal(flow.snapshot().frame, 1);
  assert.equal(flow.snapshot().sub, 2);
});

test('rop4 wiring: scene-0 funnel defaults to 163, buy arms to 48', () => {
  assert.deepEqual(evalScene0Entry({}), { scene: 163, chunk: 'F0', arm: 'default', op80: 163, hex: '5a010000000050a300' });
  assert.equal(evalScene0Entry({ buy1: true }).scene, 48);
  assert.equal(evalScene0Entry({ buy2: true }).scene, 48);
});

test('rop4 wiring: server-backed rows follow ROP4-D01 (strict-original refuses) and save-gated row refuses without save', async () => {
  const { createRoP4PatchPolicy } = await import("../../../src/packs/rop4/domain/patches/policy.js");
  const strict = createRoP4PatchPolicy('strict-original');
  const flow = createTitleFlow({ content });
  flow.boot();
  flow.tapTitle();
  for (const row of [3, 5, 6]) {
    assert.throws(() => flow.selectMenuEntry(row, { savePresent: true, policy: strict }), /live-service-excluded/);
    const tr = flow.selectMenuEntry(row, { savePresent: true });
    assert.equal(tr.offlinePolicy, 'ROP4-D01');
    flow.back();
  }
  assert.throws(() => flow.selectMenuEntry(1, { savePresent: false }), /needs a save file/);
});

// ---- 3. op34 hand-off: launch shape + one-shot verdict dispatch ----

test('rop4 wiring: op34 operands map to minigame-host launch fields', () => {
  const block = launchMinigame({
    gameIdx: 0, prompt: 'tutorial', winEvt: 10, loseEvt: 11, data: { row: [1, 2, 3, 4, 5, 6, 7, 8, 0] },
  });
  assert.ok(block instanceof BlockPuzzleSession);
  assert.equal(block.winEvt, 10);
  assert.equal(block.loseEvt, 11);
  const door = launchMinigame({
    gameIdx: 4, prompt: null, winEvt: 20, loseEvt: 21,
    data: { window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  assert.ok(door instanceof DoorBlockSession);
  assert.throws(() => launchMinigame({ gameIdx: 11, winEvt: 1, loseEvt: 2 }), RangeError);
});

test('rop4 wiring: resolve() latches once and emits the CheckAndDoEvent record', () => {
  const session = new MinigameSession({ gameIdx: 5, prompt: null, winEvt: 30, loseEvt: 31 });
  const dispatch = session.resolve(true);
  assert.deepEqual({ ...dispatch }, { trigger: 0xFF, event: 30, bool: true });
  assert.equal(VERDICT_TRIGGER, 0xFF);
  assert.equal(session.resolve(false), null);
  assert.equal(session.resolveCount, 1);
  assert.ok(!('bank' in session) && !('switchBank' in session), 'verdicts write NO bank');
  const lost = new MinigameSession({ gameIdx: 5, prompt: null, winEvt: 30, loseEvt: 31 });
  assert.deepEqual({ ...lost.resolve(false) }, { trigger: 0xFF, event: 31, bool: false });
});

test('rop4 wiring: op43 is the credits and runs — the fail-closed era is over', () => {
  const routeOf = (op) => ROP4_FUNCTION_ROUTES[op];
  assert.equal(routeOf(34).route, 'run', 'op34 wired to the minigame host (greedy2)');
  assert.equal(routeOf(38).route, 'run', 'op38 wired to QteSession (greedy2)');
  // op43 is MovieSkip/staff-roll. It was fail-closed for most of this port and
  // that pin outlived the landing by half a day. A move BACK to 'fail-closed'
  // would mean the credits stopped rolling and ending 35 lost its staff park --
  // the only ending in the pack that reaches one.
  assert.equal(routeOf(43).route, 'run');
  assert.equal(routeOf(111).route, 'run');
  assert.equal(routeOf(26).route, 'run');
});

// ---- 4. op26/op111 hand-off: death vs gallery routing ----

test('rop4 wiring: death ending holds gameover, unlocks, quicksaves, continues', () => {
  assert.equal(content.endings.length, 40);
  assert.ok(isDeathEnding(19));
  assert.ok(!isGalleryEnding(19));
  const screen = new RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 19, gameoverInChunk: true, trailingTexts: ['a', 'b'] }), 'gameover-hold');
  const copy = screen.overlayCopy();
  assert.equal(copy.title, content.endings[19].title);
  assert.equal(copy.imageColumn, null);
  assert.equal(screen.releaseGameover(), 'unlock');
  const unlockState = createUnlockState();
  screen.unlock(unlockState);
  assert.deepEqual(screen.completeText(), ['a', 'b']);
  const prompt = screen.quicksave();
  assert.equal(prompt.type, 'quicksavePrompt');
  assert.deepEqual(prompt.frame, [2, 0xd]);
  const outcome = screen.dismissQuicksave();
  assert.deepEqual({ ...outcome }, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 19 });
});

test('rop4 wiring: gallery endings carry no gameover; only ending 35 reaches credits', () => {
  assert.ok(isGalleryEnding(35));
  assert.equal(ROP4_CREDITS_PAIRED_ID, 35);
  assert.equal(creditsReachable(35, true), true);
  assert.equal(creditsReachable(35, false), false);
  assert.equal(creditsReachable(19, true), false);
  const screen = new RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true }), 'credits');
  screen.runCredits();
  screen.unlock(createUnlockState());
  // Unattested pairings throw instead of inventing a flow.
  assert.throws(() => screen.start({ endingId: 36, gameoverInChunk: false, creditsInChunk: true }), RangeError);
  assert.throws(() => screen.start({ endingId: 19, gameoverInChunk: false }), RangeError);
  assert.throws(() => screen.start({ endingId: 35, gameoverInChunk: true }), RangeError);
});

test('rop4 wiring: unlock bank counts through the 11-byte 2-bit state', () => {
  const state = createUnlockState();
  applyUnlock(state, 19);
  applyUnlock(state, 35);
  assert.equal(state.bank.length, 11);
  assert.equal(ROP4_ENDING_COUNT, 40);
});

// ---- 5. connected call sites: scene render + dialogue + input ----

test('rop4 wiring: room draw list builds background-first with sprite assets', () => {
  const list = buildRoP4RoomDrawList({
    scene: { id: 0, mapFile: 0, bgm: 255, entry: 0, bg: 40 },
    mapFile: {
      sections: [],
      keyedA: [{ f: [5, 10, 20], extra: 7 }],
      keyedB: [],
      keyedC: [],
    },
    bg: { asset: 'df524_0', w: 400, h: 240, bpp: 8 },
  });
  const calls = list.calls;
  assert.equal(calls[0].kind, 'background');
  assert.equal(calls[0].asset, 'df524_0');
  const sprite = calls.find((c) => c.kind === 'sprite');
  assert.equal(sprite.family, 'colAni');
  assert.equal(sprite.defAsset, 'df943_0');
  assert.equal(sprite.imgAsset, 'df619_0');
  assert.equal(sprite.evtIdx, 7);
});

test('rop4 wiring: markup parses to laid-out pause-delimited pages', () => {
  // Markup input is CP949 body bytes (NUL stripped); ASCII-only keeps it trivial.
  const body = Uint8Array.from(Buffer.from('ab;cd`ef', 'latin1'));
  const segments = parseRoP4Markup(body, 'chunk');
  const laid = layoutRoP4Dialogue(segments, 'chunk');
  assert.equal(laid.pages.length, 2);
  assert.equal(laid.pages[0].lines.map((l) => l.text).join('|'), 'ab|cd');
  assert.equal(laid.pages[1].lines.map((l) => l.text).join('|'), 'ef');
});

test('rop4 wiring: select layout bars follow the op family', () => {
  const group = layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'] }, 'select');
  assert.equal(group.barCount, 3);
  assert.equal(group.bars.length, 3);
  assert.equal(group.question, null);
  const asked = layoutRoP4Select({ opcode: 106, options: ['a', 'b', 'c'], question: '?' }, 'select');
  assert.equal(asked.question.text, '?');
  assert.throws(() => layoutRoP4Select({ opcode: 104, options: ['a', 'b'] }, 'select'), /needs 3 bars/);
});

test('rop4 wiring: tap resolves placement to a cond chunk, misses stop clean', () => {
  const decodedMap = {
    sections: [{ x: 1, y: 1, count: 1, entries: [{ f: [10, 20, 30, 40], extra: 7 }] }],
    keyedA: [],
  };
  const sceneRecord = {
    id: 0,
    conditions: { count: 8, chunks: [{ id: 7, hex: 'ff' }] },
    functions: { count: 0, chunks: [] },
  };
  const hit = tapAction4(decodedMap, sceneRecord, 20, 30);
  assert.equal(hit.tap.kind, 'hit');
  assert.equal(hit.tap.hit.evtIdx, 7);
  assert.deepEqual({ ...hit.resolution }, { status: 'chunk', condId: 7 });
  const miss = tapAction4(decodedMap, sceneRecord, 390, 230);
  assert.equal(miss.tap.kind, 'miss');
  assert.equal(miss.resolution, null);
});

test('rop4 wiring: evtIdx misses dangle by named reason, never chunk 0', () => {
  const bank = { conditions: { count: 2, chunks: [{ id: 0, hex: 'ff' }, { id: 1, hex: '' }] } };
  assert.deepEqual({ ...resolveEvtIdx(bank, 5) }, { status: 'dangle', reason: 'out-of-range' });
  assert.deepEqual({ ...resolveEvtIdx(bank, -1) }, { status: 'dangle', reason: 'negative' });
  assert.deepEqual({ ...resolveEvtIdx(bank, 1) }, { status: 'dangle', reason: 'empty-chunk' });
});

test('rop4 wiring: key + touch-phase classification follows the audited masks', () => {
  assert.equal(classifyKey4(0x10), 'ok');
  assert.equal(classifyKey4(0x1000), 'ok');
  assert.equal(classifyKey4(0x40000), 'skip');
  assert.equal(classifyKey4(1), 'direction');
  assert.equal(classifyKey4(0x8000), 'direction');
  assert.equal(classifyKey4(0xdead), 'unknown');
  assert.deepEqual({ ...touchPhase4('press', true) }, { kind: 'cursor-track' });
  assert.deepEqual({ ...touchPhase4('release', true) }, { kind: 'confirm-tap' });
  assert.deepEqual({ ...touchPhase4('release', false) }, { kind: 'ignored', why: 'outside-game-frame' });
});
});
