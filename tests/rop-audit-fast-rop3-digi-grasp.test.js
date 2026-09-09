import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import {
  digiView, graspView, nativeDigiCommand, nativeDigiCreate, nativeDigiFrame, nativeDigiKey, nativeDigiStart,
  nativeGraspCreate, nativeGraspFrame, nativeGraspKey, readDigiGraspContract, runDigiGraspAudit,
} from '../tools/rop-audit/rop3-digi-grasp-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost } from '../tools/rop-audit/rop3-gauge-clock-fast-audit.mjs';
import * as rules from '../src/game/rop3/minigames/index.js';
import * as painter from '../src/render/rop3/minigame.js';
import * as artContract from '../src/game/rop3/minigames/contract.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readDigiGraspContract(readFileSync(ELF));
const rng = (start = 0) => { let at = start; return (lo, hi) => { assert.equal(lo, 0); assert.equal(hi, 11); return at++ % 12; }; };
const digiState = (c, slot = 4, round = 0) => nativeDigiStart({ ...nativeDigiCreate(slot, c), round: round - 1 }, rng(), c);

function armedGaugeHost() {
  const host = extractGaugeHost(readFileSync(resolve(ROOT, 'src/app.js'), 'utf8'));
  // This extractor starts its clock at 100 and omits the start/show owner.
  // Supply its boundary arm explicitly: MyTimer_setTimer @0x7ea1c = 10 ms.
  return { ...host, source: `rop3.session._hostPumpDeadline = 110;\n${host.source}` };
}

test('Digi/Grasp native contract resolves target bytes, length bases and all61 key branches', fixture, () => {
  const c = contract();
  assert.deepEqual(c.digiBase, { 4: 3, 5: 5 });
  assert.deepEqual(c.graspTarget, [0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]);
  assert.equal(c.graspKeyTargets.length, 61);
  for (const [key, target] of [[-4, 0x7db8c], [-3, 0x7db54], [-2, 0x7db30], [-1, 0x7dad4], [54, 0x7db8c], [52, 0x7db54], [56, 0x7db30], [50, 0x7dad4]]) assert.equal(c.graspKeyTargets[key + 4], target);
});

test('Changed original bytes are rejected before either model is used', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x7c510] ^= 1;
  assert.throws(() => readDigiGraspContract(changed), /Unreviewed native binary/);
});

test('Native Digi rejects nonadjacent repeats and generates sequentially, not all digits upfront', () => {
  for (const [source, len, expected, calls] of [
    [[0, 1, 0, 2], 3, [0, 1, 2], 4],
    [[0, 0, 1, 2, 3], 4, [0, 1, 2, 3], 5],
    [[0, 1, 2, 2, 1, 0, 3], 4, [0, 1, 2, 3], 7],
  ]) {
    let at = 0;
    const result = nativeDigiCommand((lo, hi) => { assert.equal(lo, 0); assert.equal(hi, 11); return source[at++]; }, len);
    assert.deepEqual(result, expected); assert.equal(at, calls);
  }
});

test('Digi command oracle refuses unsupported lengths, invalid rolls and nonterminating rejection streams', () => {
  for (const len of [0, 2, 8, 3.5]) assert.throws(() => nativeDigiCommand(rng(), len), /length3..7/);
  for (const value of [-1, 12, 0.5, NaN]) assert.throws(() => nativeDigiCommand(() => value, 3), /inclusive0..11/);
  let calls = 0;
  assert.throws(() => nativeDigiCommand(() => { calls += 1; return 0; }, 3), /rejection budget/);
  assert.equal(calls, 1000);
});

test('Digi native intro stays phase-1 until close, with base length and no RNG consumption', fixture, () => {
  const c = contract();
  for (const slot of [4, 5]) {
    const initial = nativeDigiCreate(slot, c);
    assert.equal(initial.phase, -1); assert.equal(initial.round, -1); assert.equal(initial.popup, 'intro');
    assert.equal(initial.len, c.digiBase[slot]); assert.equal(initial.pos, 0);
    const opened = nativeDigiStart(initial, rng(), c);
    assert.equal(opened.phase, 0); assert.equal(opened.tick, 0); assert.equal(opened.round, 0); assert.equal(opened.popup, 'play');
    assert.equal(initial.phase, -1, 'opening does not mutate input state');
  }
});

test('Digi every reviewed round opens input exactly after4+4+5*len render updates', fixture, () => {
  const c = contract();
  for (const slot of [4, 5]) for (let round = 0; round <= 2; round += 1) {
    let s = digiState(c, slot, round); const frames = 8 + 5 * s.len;
    for (let frame = 1; frame <= frames; frame += 1) {
      s = nativeDigiFrame(s, rng(), c);
      assert.equal(s.phase === 3, frame === frames);
    }
    assert.equal(s.playIdx, s.len); assert.equal(s.tick, 0);
  }
});

test('Digi key mapping covers all12 literal digits; play CLR and non-input phases are inert', fixture, () => {
  const c = contract(), base = digiState(c), input = { ...base, phase: 3 };
  for (const [i, char] of [...'123456789*0#'].entries()) {
    const next = nativeDigiKey(input, char.charCodeAt(0));
    assert.equal(next.pos, 1); assert.equal(next.input[0], i); assert.equal(next.last, i);
  }
  for (const key of [-16, -5, -4, -9999, 0, 255]) assert.deepEqual(nativeDigiKey(input, key), input);
  for (const phase of [0, 1, 2]) assert.deepEqual(nativeDigiKey({ ...base, phase }, 49), { ...base, phase });
  assert.equal(input.pos, 0);
});

test('Digi correct nonfinal verdict updates next-round tick in the same frame, final round opens success', fixture, () => {
  const c = contract();
  for (const slot of [4, 5]) for (let round = 0; round <= 2; round += 1) {
    const base = digiState(c, slot, round), s = { ...base, phase: 3, pos: base.len, input: [...base.cmd], last: base.cmd.at(-1) };
    const end = nativeDigiFrame(s, rng(), c);
    if (round === 2) { assert.equal(end.popup, 'success'); assert.equal(end.round, 2); }
    else { assert.equal(end.phase, 0); assert.equal(end.tick, 1); assert.equal(end.round, round + 1); assert.equal(end.len, base.len + 1); assert.equal(end.pos, 0); }
    assert.equal(s.phase, 3); assert.equal(s.round, round);
  }
});

test('Digi every single wrong completed digit fails; partial matching inputs do not judge', fixture, () => {
  const c = contract(), base = digiState(c, 5, 2);
  for (let pos = 0; pos < base.len; pos += 1) {
    const partial = { ...base, phase: 3, pos, input: base.cmd.slice(0, pos), last: pos ? base.cmd[pos - 1] : -9999 };
    assert.equal(nativeDigiFrame(partial, rng(), c).popup, 'play');
    const input = [...base.cmd]; input[pos] = (input[pos] + 1) % 12;
    assert.equal(nativeDigiFrame({ ...base, phase: 3, pos: base.len, input, last: input.at(-1) }, rng(), c).popup, 'failure');
  }
});

test('Digi reference refuses out-of-scope state and distinguishes full input key boundary from frame verdict', fixture, () => {
  const c = contract(), s = digiState(c);
  for (const extras of [{ slot: 10 }, { phase: -1 }, { phase: 4 }, { round: 3 }, { len: 7 }, { tick: 4 }, { pos: 1 }, { popup: 'intro' }, { cmd: [12, 1, 2] }]) assert.throws(() => nativeDigiFrame({ ...s, ...extras }, rng(), c), /Unreviewed Digi/);
  assert.throws(() => nativeDigiKey(s, 1.5), /signed32/);
  const full = { ...s, phase: 3, pos: s.len, input: [...s.cmd], last: -9999 };
  assert.throws(() => nativeDigiKey(full, 49), /Full Digi input key boundary/);
  assert.throws(() => nativeDigiFrame(full, rng(), c), /last-digit latch/);
});

test('Visible projections omit dead playback indices, untyped storage and swapStage-only diagnostics', fixture, () => {
  const s = { ...digiState(contract()), phase: 3 };
  assert.deepEqual(digiView({ ...s, playIdx: 3, tick: 0 }), digiView({ ...s, playIdx: -1, tick: 3, input: [99] }));
  const g = nativeGraspCreate(); assert.deepEqual(graspView(g), graspView({ ...g, swapStage: 1 }));
});

test('Grasp control branches clamp every grid edge and support native numeric aliases', fixture, () => {
  const c = contract();
  for (let cursor = 0; cursor < 16; cursor += 1) for (const [keys, expected] of [
    [[-1, 50], cursor > 3 ? cursor - 4 : cursor], [[-2, 56], cursor <= 11 ? cursor + 4 : cursor],
    [[-3, 52], cursor % 4 ? cursor - 1 : cursor], [[-4, 54], cursor % 4 < 3 ? cursor + 1 : cursor],
  ]) for (const key of keys) assert.equal(nativeGraspKey({ ...nativeGraspCreate(), cursor }, key, c).cursor, expected);
  assert.equal(nativeGraspKey(nativeGraspCreate(), -16, c).done, true);
  assert.equal(nativeGraspKey(nativeGraspCreate(), -16, c).success, false);
});

test('Grasp swaps once, clears selection immediately, then clears next-frame new selection during recovery', fixture, () => {
  const c = contract(), s = { ...nativeGraspCreate(), held: 0, cursor: 1, swapStage: 2 };
  const swapped = nativeGraspFrame(s, c);
  assert.deepEqual(swapped.tiles.slice(0, 3), [1, 0, 2]); assert.equal(swapped.held, -1); assert.equal(swapped.swapStage, 1);
  const selected = nativeGraspKey(swapped, -5, c); assert.equal(selected.held, 1);
  const recovered = nativeGraspFrame(selected, c); assert.equal(recovered.held, -1); assert.equal(recovered.swapStage, 0);
  assert.deepEqual(recovered.tiles, swapped.tiles); assert.equal(s.tiles[0], 0);
});

test('Grasp identity/target and same-cell swaps use exact target equality, with unsupported contexts rejected', fixture, () => {
  const c = contract();
  for (const [tiles, expected] of [[nativeGraspCreate().tiles, 'play'], [c.graspTarget, 'success']]) {
    const s = { ...nativeGraspCreate(), tiles, held: 7, cursor: 7, swapStage: 2 };
    assert.equal(nativeGraspFrame(s, c).popup, expected);
    assert.deepEqual(nativeGraspFrame(s, c).tiles, tiles);
  }
  for (const extras of [{ cursor: 16 }, { held: -2 }, { swapStage: 2 }, { tiles: Array(16).fill(0) }, { popup: 'success' }]) assert.throws(() => nativeGraspFrame({ ...nativeGraspCreate(), ...extras }, c), /Unreviewed Grasp/);
});

// 2026-10-01 parity port (move-back-means): keyup is MiniGame_KeyReleased
// @0x78ce8 for EVERY slot (it clears _iKeyCode/_lMouseCTime), and a key is
// latched by KeyPressed @0x7d720 and consumed by the next frame's KeyProc.
test('Shared actual-host harness does not auto-select no-intro Grasp; a latched key acts on the next frame', async () => {
  const host = armedGaugeHost();
  const live = createRop3MiniHost(host, rules, painter, artContract);
  live.start(10); assert.equal(live.state().held, -1);
  live.key('Enter', true); assert.equal(live.state().held, -1);
  live.key('Enter'); assert.equal(live.state().held, -1, 'latched only'); await live.pump(150);
  assert.equal(live.state().held, 0, 'the frame KeyProc took the OK (0x7db28)');
  assert.ok(live.plan().draws.some((d) => d.k === 'rect' && d.w === 0x1e), 'Grasp_drawCursor @0x78ffc outer rect');
  live.start(4, { ctx: { rng: rng() }, closeIntro: false });
  assert.equal(live.state().popup, 'intro'); await live.pump(200); live.paint(); assert.ok(live.plan().draws.some((d) => d.k === 'textOutline'));
  assert.ok(live.images().some((d) => d.src === 'i/MGR_MINI_POP'));
  live.key('Enter', true); assert.equal(live.state().popup, 'intro');
});

test('Shared actual-host harness executes real visibility and pause gates on DOWN and UP', async () => {
  const live = createRop3MiniHost(armedGaugeHost(), rules, painter, artContract);
  let now = 100;
  for (const blocked of [{ hidden: true }, { paused: true }]) {
    live.inputState(); live.start(10);
    live.inputState(blocked); live.key('Enter'); live.key('Enter', true);
    live.inputState(); await live.pump(now += 50);
    assert.equal(live.state().held, -1, 'blocked DOWN cannot become a later pickup');
  }
  for (const blocked of [{ hidden: true }, { paused: true }]) {
    live.inputState(); live.start(10); live.key('Enter');
    live.inputState(blocked); live.key('Enter', true);
    live.inputState(); await live.pump(now += 50);
    assert.equal(live.state().held, 0, `blocked UP cannot erase a visible latched key (${JSON.stringify(blocked)})`);
  }
});

test('Digi/Grasp audit covers declared finite domains, separates diagnostics and refuses unsealed certification', fixture, async () => {
  const r = await runDigiGraspAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.equal(r.source_before, null);
  assert.deepEqual(r.checks.map((row) => row.cases), [8640, 13200, 6768, 1, 220000, 149600, 31232, 2, 2, 2, 1]);
  assert.equal(r.cases, 429448); assert.equal(r.mismatches, r.checks.reduce((n, row) => n + row.mismatches, 0));
  assert.equal(r.host_traces.length, 7); assert.equal(Object.keys(r.host_sha256).length, 12); // includes text/env seams and both real v6 delivery helpers
  assert.ok(r.diagnostics.grasp_stage_only_differences <= r.diagnostics.grasp_stage_differences);
  assert.equal(r.diagnostics.grasp_unreachable_recovery_contexts_excluded, 70400);
  assert.equal(r.script_census.chunks, 3774);
  assert.deepEqual(r.script_census.sites.map((s) => [s.scene, s.chunk, s.slot]), [[41, 27, 4], [63, 24, 10], [63, 25, 10]]);
  assert.ok(r.not_checked.some((s) => s.includes('pos==len')));
  // Do not pin current game defects as required test outcomes. A later game
  // repair may reduce mismatch counts without weakening these audit domains.
  await assert.rejects(runDigiGraspAudit(ROOT), /fresh process/);
});

test('Digi/Grasp CLI rejects unknown options and cannot overwrite prior audit evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-digi-grasp-fast-audit.mjs');
  const unknown = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(unknown.status, 2); assert.match(unknown.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-digi-grasp-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-digi-grasp-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
