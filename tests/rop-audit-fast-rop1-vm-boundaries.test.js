import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  CANDIDATE_IDS, readVmBoundaryContract, nativeFlashArgs, nativeNegativeChar, nativeEdgeStore,
  nativeMarkerTrace, loadVmBoundaryModules, vmFixture, executeOne, vmStepHost, replayFlash,
  replaySkipMovement, replaySkipBarriers, replaySkipWrites, classifyVmCandidates, runVmBoundaryAudit,
} from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const result = await runVmBoundaryAudit(root, { measureSource: false });
const m = await loadVmBoundaryModules(root);
const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), ['gameStep']);

test('unsealed checks never claim full pack parity or a sealed result', () => {
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true); assert.equal(result.reviewed_native.length, 27);
});
test('the same source root must be checked in a fresh process', async () => {
  await assert.rejects(runVmBoundaryAudit(root, { measureSource: false }), /fresh process.*ESM/);
});
test('an unreviewed native binary is rejected rather than blessed by an old oracle', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  assert.equal(readVmBoundaryContract(bytes).flashMultiplier, 0x51eb851f);
  bytes[0x38364] ^= 1; assert.throws(() => readVmBoundaryContract(bytes), /Unreviewed native binary/);
});
test('all 71 original maps bind both script tables and exact raw bytes', () => {
  const c = result.corpus;
  assert.deepEqual([c.maps, c.function_chunks, c.instructions, c.condition_chunks, c.condition_nodes], [71, 1017, 9540, 564, 3313]);
  assert.deepEqual([c.max_condition_depth, c.max_condition_nodes_per_chunk], [1, 45]);
  assert.equal(c.raw_map_digest, 'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
});
test('non-corpus boundaries are not silently turned into shipped gameplay bugs', () => {
  const c = result.corpus;
  for (const op of [8, 40, 42, 43, 255]) assert.equal(c.by_opcode[op], 0);
  assert.equal(c.condition_code5_sites, 0); assert.equal(c.unsafe_edge_sites, 0);
  assert.equal(c.unsafe_guard_sites, 0); assert.equal(c.sprite_mode_ge2_sites, 0);
  assert.deepEqual([c.by_opcode[47], c.by_opcode[48], c.by_opcode[53], c.by_opcode[54], c.by_opcode[56]], [359, 26, 52, 25, 162]);
});
test('flash quotient survives r1 and matches every u8 input, including actual modes2', () => {
  assert.deepEqual(result.flash, { comparisons: 256, differences: 0, examples: [] });
  for (const [packed, mode, count] of [[0, 0, 0], [99, 0, 99], [100, 1, 0], [103, 1, 3], [202, 2, 2], [255, 2, 55]]) {
    assert.deepEqual(nativeFlashArgs(packed), { mode, count });
  }
  assert.throws(() => nativeFlashArgs(256)); assert.throws(() => nativeFlashArgs(-1));
});
test('flash oracle detects a mode-discard mutant', () => {
  class DropFlashMode extends m.core.GameSession {
    execute(entry, ins) { const ret = super.execute(entry, ins); if (ins.opcode === 48 && this.mapFx) this.mapFx.mode = 0; return ret; }
  }
  assert.equal(replayFlash({ ...m, core: { GameSession: DropFlashMode } }, 0x51eb851f).differences, 156);
});
test('skip setters and ongoing camera/cursor processors both snap natively', () => {
  assert.deepEqual(result.movement.positions, { comparisons: 146, differences: 0, examples: [] });
  assert.equal(result.movement.focus_cancel.comparisons, 2); assert.equal(result.movement.focus_cancel.differences, 0);
  // EventMgr_onFunctions 0x38bd0 -> Cursor_moveCenter 0x30cfc..0x30d68 adds DPY=52;
  // Approved ROP1-B15 (S05-02) centers within camera coordinates without DPY=52.
  assert.equal(result.movement.opcode8_duplicate.comparisons, 3);
  assert.equal(result.movement.opcode8_duplicate.differences, 3);
  assert.equal(result.movement.opcode8_duplicate.examples.length, 3);
  for (const e of result.movement.opcode8_duplicate.examples) {
    assert.deepEqual(e.actual, { x: e.expected.x, y: e.expected.y - 52 });
  }
});
test('movement checks notice an incorrect one-step instead of snap mutation', () => {
  class SingleStepCamera extends m.core.GameSession { finishCameraInstant() { this.camera.x += 5; } }
  assert.ok(replaySkipMovement({ ...m, core: { GameSession: SingleStepCamera } }).positions.differences > 0);
});

test('scripted cursor checks reject an option-0 immediate camera-follow mutant', () => {
  class ImmediateCursorCamera extends m.core.GameSession {
    applyScriptedCursorDelta(view, dx, dy) {
      const moved = super.applyScriptedCursorDelta(view, dx, dy);
      if (this.cursorCameraTarget) moved.camera = { ...this.cursorCameraTarget };
      return moved;
    }
  }
  assert.ok(replaySkipMovement({ ...m, core: { GameSession: ImmediateCursorCamera } }).positions.differences > 0);
});
test('60 corpus-operand barriers run in exactly one actual host gameStep each', () => {
  // EventMgr_tickEvent 0x3957c -> EventMgr_movieSkip 0x37a5c clears only the entry wait;
  // EventMgr_tick 0x39380..0x393a4 stops on op17 (0x38b40) and op15/op21 mode 0 (0x36ae0, 0x36b70) returning 0.
  assert.deepEqual([result.barriers.cases, result.barriers.differences, result.barriers.immediate_control], [60, 0, 1]);
  assert.ok(result.barriers.rows.every(r => r.web_vm_ticks === 1 && r.web_after_one_game_step === 0 && !r.different));
  const count = op => result.barriers.rows.filter(r => r.site.opcode === op).length;
  assert.deepEqual([count(17), count(15), count(21)], [36, 23, 1]);
});
test('bounded single-barrier in-memory repair removes the sentinel timing differences', () => {
  class OneBarrier extends m.core.GameSession {
    tickSkipping() { this.delayTicks = 0; this.wait = null; this.pump(); return this.snapshot(); }
    execute(entry, ins) {
      if ([15, 21].includes(ins.opcode)) {
        const was = this.skipping; this.skipping = false;
        try { return super.execute(entry, ins); } finally { this.skipping = was; }
      }
      return super.execute(entry, ins);
    }
  }
  const repaired = replaySkipBarriers({ ...m, core: { GameSession: OneBarrier } }, host, result.corpus);
  assert.equal(repaired.cases, 60); assert.equal(repaired.differences, 0); assert.equal(repaired.immediate_control, 1);
  class DrainPastBarriers extends m.core.GameSession {
    tickSkipping() {
      while (this.wait === 'delay' || this.wait === 'image' || this.wait === 'animation') {
        this.delayTicks = 0; this.effectImage = null; this.effectSprite = null; this.wait = null; this.pump();
      }
      return this.snapshot();
    }
  }
  const drained = replaySkipBarriers({ ...m, core: { GameSession: DrainPastBarriers } }, host, result.corpus);
  assert.equal(drained.cases, 60); assert.equal(drained.differences, 60); assert.equal(drained.immediate_control, 1);
});
test('vmStepHost binds inert choiceOwner and runs consumeNativeChoicePoint before session.tick in gameStep', () => {
  // EventMgr_Render 0x39744 -> 0x396a8 runs EventMgr_checkTouchPoint 0x35788
  // (Approved ROP1-B20 choice-point consumer) before EventMgr_tickEvent 0x39510.
  const s = vmFixture(m);
  s.wait = 'delay'; s.delayTicks = 10; s.skipping = true;
  const h = vmStepHost(host, s);
  assert.equal(h.ctx.choiceOwner, null);
  assert.equal(typeof h.ctx.consumeNativeChoicePoint, 'function');
  const order = [];
  const origChoice = h.ctx.consumeNativeChoicePoint;
  h.ctx.consumeNativeChoicePoint = () => { order.push('choice'); return origChoice(); };
  const origTick = s.tick.bind(s);
  s.tick = () => { order.push('tick'); return origTick(); };
  h.step();
  assert.deepEqual(order, ['choice', 'tick']);
  assert.equal(h.tickCalls(), 1);
});
test('skip cover changes are separated from inert flash bookkeeping', () => {
  // EventMgr_setScreenEffect 0x38264..0x38288 returns on _bSkipEvent != 0 before blind/cover/flash writes;
  // Approved ROP1-B138 (S04-02) applies only the in-skip arms (Map_setBlind mode 0 0x4e7cc, Map_SetEffCoverIn 0x4e85c)
  // to clear covered on the 50 corpus in-effect sites when covered starts true, keeping out-effects and blind/cover/flash untouched.
  // Approved ROP1-B346 (S04-V01) additionally applies the OUT skip arms (Map_setBlind 0x4e784,
  // Map_SetEffCoverOut 0x4e90c): 61 corpus OUT comparisons starting uncovered now differ from
  // the APK gate (web covered=true, native leaves false). 50 (B138 IN) + 61 (B346 OUT) = 111.
  assert.equal(result.skip_writes.comparisons, 274); assert.equal(result.skip_writes.differences, 111);
  assert.equal(result.skip_writes.covered_only.differences, 111);
  assert.equal(result.skip_writes.covered_only.comparisons, 274);
  assert.equal(result.skip_writes.examples.length, 8);
  for (const e of result.skip_writes.examples) {
    assert.deepEqual({ blind: e.actual.blind, cover: e.actual.cover, flash: e.actual.flash }, { blind: null, cover: null, flash: null });
    const isOut = e.input.site.operands[0] > 99;
    if (isOut) {
      // Approved ROP1-B346 OUT class: native leaves covered at its input (false); web applies the OUT arm.
      assert.equal(e.input.covered, false);
      assert.equal(e.expected.covered, false);
      assert.equal(e.actual.covered, true);
    } else {
      // Approved ROP1-B138 IN class: native leaves covered at its input (true); web clears it.
      assert.equal(e.input.covered, true);
      assert.equal(e.expected.covered, true);
      assert.equal(e.actual.covered, false);
    }
  }
  const s = vmFixture(m); s.skipping = true; const covered = s.game.covered;
  executeOne(s, 48, [202]); assert.equal(s.mapFx, null); assert.equal(s.game.flash, null); assert.equal(s.game.covered, covered);
  class UngatedSkipWrite extends m.core.GameSession {
    execute(entry, ins) {
      if (![41, 45, 48].includes(ins.opcode)) return super.execute(entry, ins);
      const pack = this.gamePack; this.gamePack = { ...pack, id: 0 };
      try { return super.execute(entry, ins); } finally { this.gamePack = pack; }
    }
  }
  const ungated = replaySkipWrites({ ...m, core: { GameSession: UngatedSkipWrite } }, result.corpus);
  assert.equal(ungated.comparisons, 274); assert.equal(ungated.differences, 274);
  assert.equal(ungated.covered_only.differences, 111);
});
test('FF consumes two following bytes natively, not two independent web opcodes', () => {
  const rows = result.boundaries.markers;
  assert.equal(rows[0].web.error, 'ScriptDecodeError');
  assert.deepEqual(rows[1].web.map(x => x.opcode), [255, 9, 9, 55]);
  assert.deepEqual(rows[1].native.filter(x => x.opcode !== 255).map(x => x.opcode), [55]);
  assert.equal(rows[0].native[0].dispatched, true); assert.equal(rows[1].native[0].dispatched, false);
  assert.throws(() => nativeMarkerTrace([255, 9])); assert.throws(() => nativeMarkerTrace([42]));
});
test('negative char aliases -1 through -3 read zero, with no invented preceding memory', () => {
  for (const row of [-3, -2, -1]) for (let byte = 0; byte < 256; byte++) assert.equal(nativeNegativeChar(row, byte), 0);
  assert.throws(() => nativeNegativeChar(-4, 0)); assert.throws(() => nativeNegativeChar(0, 0));
  assert.equal(result.boundaries.negative_chars.length, 12);
  assert.ok(result.boundaries.negative_chars.every(r => r.web_error === 'RangeError' && !r.session_blocked));
});
test('edge checks keep native out-of-bank addresses separate from unknown memory effects', () => {
  assert.equal(result.boundaries.valid_edges.comparisons, 12); assert.equal(result.boundaries.valid_edges.differences, 0);
  assert.equal(result.boundaries.invalid_edges.cases, 756); assert.equal(result.boundaries.invalid_edges.web_ignored, 756);
  assert.deepEqual(nativeEdgeStore(4, 255), { address: 0x8ba60, value: 255, within_four_byte_bank: false });
  assert.throws(() => nativeEdgeStore(-1, 0)); assert.throws(() => nativeEdgeStore(256, 0));
});
test('guard-policy cases and lazy false-prefix cases fail closed in the web VM', () => {
  assert.ok(result.boundaries.guards.every(r => r.blocked && r.error === 'GameHaltError'));
  assert.equal(result.boundaries.guards.find(x => x.opcode === 47).native_zero_divide_result, 0);
  assert.ok(result.boundaries.malformed_dead_tails.every(r => r.web_blocked && !r.native_reads_tail));
});
test('well-formed depth33 windows are distinguished from malformed input and native stack proof', () => {
  assert.deepEqual(result.boundaries.valid_nested_depth_boundary, { depth: 33, byte_length: 101, all_windows_fit: true,
    web_error: 'GameHaltError', web_blocked: true, native_stack_outcome: 'NOT_TESTED' });
});
test('absent42/43 only reproduce under explicitly supplied active camera state', () => {
  for (const row of result.boundaries.effect_wait) {
    assert.deepEqual(row.native_after_movie_tick, { camera: { x: 105, y: 105 }, event_bit: 0 });
    assert.deepEqual(row.web, { camera: { x: 100, y: 100 }, event_bit: 1 });
  }
  for (const opcode of [42, 43]) { const s = vmFixture(m); executeOne(s, opcode); s.tick(); assert.equal(s.wait, null); }
});
test('mode1 is an immediate control, mode0 is the known pacing issue, modes2+ absent', () => {
  const rows = result.boundaries.sprite_modes;
  assert.equal(rows.length, 14);
  // EventMgr_setEffectImage 0x36ae0..0x36ae8 (op15) and 0x36b70..0x36b78 (op21) return 1 iff mode == 1.
  assert.ok(rows.filter(r => r.mode === 1).every(r => r.native_dispatch_continue && r.web_dispatch_continue));
  assert.ok(rows.filter(r => r.mode === 0).every(r => r.native_skip_fastfinish && !r.native_dispatch_continue && !r.web_dispatch_continue && r.web_wait === 'animation'));
  assert.equal(rows.filter(r => r.mode >= 2 && !r.native_dispatch_continue && !r.web_dispatch_continue && r.web_wait === 'animation').length, 10);
});
test('opcode40 reports the native flag without inventing a visible normal-game defect', () => {
  assert.equal(result.boundaries.text40[0].native_checkColorPrv_write, 1);
  assert.equal(result.boundaries.text40[1].native_checkColorPrv_write, null);
  assert.equal(result.candidates.find(c => c.id.startsWith('op40')).classification, 'NON_CORPUS_FLAG_WITHOUT_VISIBLE_PROOF');
});
test('all13 candidates are unique, and missing or conflicting evidence is not accepted', () => {
  assert.equal(CANDIDATE_IDS.length, 13); assert.equal(new Set(CANDIDATE_IDS).size, 13);
  assert.deepEqual(result.candidates.map(x => x.id), CANDIDATE_IDS);
  assert.throws(() => classifyVmCandidates({}), /Missing evidence/);
  const changed = classifyVmCandidates({ ...result.summary, flash_differences: 1, movement_differences: 1, unsafe_edge_sites: 1 });
  assert.equal(changed.filter(x => x.classification === 'REVIEW_REQUIRED').length, 3);
  assert.equal(result.candidates[1].classification, 'CHECKED_CASES_MATCH');
  // Approved ROP1-B138 (S04-02): covered_differences === 50 (skip_write_differences === 50) classifies as DUPLICATE_SKIP_GATE_DIFFERENCE.
  assert.equal(result.candidates[2].classification, 'DUPLICATE_SKIP_GATE_DIFFERENCE');
  assert.equal(result.candidates[5].classification, 'DUPLICATE_NON_CORPUS_CURSOR_CASE');
  assert.equal(result.candidates[7].classification, 'CHECKED_CASES_MATCH');
  assert.equal(classifyVmCandidates({ ...result.summary, barrier_differences: 60 })[1].classification, 'CONTROLLED_DIFFERENCE');
  assert.equal(classifyVmCandidates({ ...result.summary, mode_ge2_differences: 10 })[7].classification, 'NON_CORPUS_MODE_DIFFERENCE');
  assert.equal(classifyVmCandidates({ ...result.summary, mode_ge2_differences: 5 })[7].classification, 'REVIEW_REQUIRED');
});
test('CLI refuses to overwrite evidence or accept unknown flags before running', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs');
  const existing = resolve(root, 'package.json'), before = readFileSync(existing);
  const output = spawnSync(process.execPath, [tool, '--output', existing], { encoding: 'utf8', windowsHide: true });
  assert.equal(output.status, 2); assert.match(output.stderr, /Refusing to overwrite/); assert.deepEqual(readFileSync(existing), before);
  const bad = spawnSync(process.execPath, [tool, '--unknown', 'x'], { encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /Usage/);
});
