#!/usr/bin/env node
// Pack1 original-owner first-ending continuation. Plans are stimuli, not oracles.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chapterApproachActions, projectStoryBanks, nativeStoryIdle, STORY_BANKS, STORY_MENU_BANKS,
  mapNativeStoryInstructions, compareStoryTransfers } from './rop1-native-story-review.mjs';
import { replayWebWall, compareWallStory, wallKeys, WALL_ENTRY, MINI_WATCHES,
  projectLiveStoryBanks } from './rop1-native-wall-story-review.mjs';
import { applyStoryAction, drainStory } from './rop1-story-route-review.mjs';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readSlateGeometry } from './rop1-slate-touch-fast-audit.mjs';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
import { sha } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ARRAYS = ['calls', 'observations', 'observed_calls', 'instructions', 'frames', 'phases', 'inputs',
  'boot_banks', 'key_steps', 'resource_reads', 'storage_events', 'audio_events'];
// Re-pin for 1da5b575f (ROP1-B342 steps 44 and 48 in tests/headless/first-chapter-data.mjs; same commit also refined ENDING1_ROUTE steps 115, 116 and 150).
export const ENDING_INPUT_SHA256 = '702422db6cfb1dfce010e87f8bf4a11e8f69b7145891f232ba51358ce2dcfd12';
export const ENDING_WATCHES = ['GameOver_OnMsgOpen', 'GameOver_SetElementFunc', 'GameOver_load',
  'GameOver_setState', 'GameOver_initGame', 'GameOver_end'];
export async function loadCycleModules(root) {
  return { ...await loadMiniExitModules(root), cycleInput: await import(pathToFileURL(resolve(root, 'src/packs/rop1/domain/minigames/input.js')).href) };
}
export function cycleMiniPlan(id) {
  const taps = keys => keys.map(key => ({ key, frames: 1 }));
  if (id === 1) {
    const ops = taps([53]);
    for (const moves of [[], [54], [56, 52], [56, 54]]) ops.push(...taps(moves), { key: 53, frames: 30 });
    return [...ops, ...taps([53])];
  }
  if (id === 2) return taps([53, ...[7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8].map(c => c + 49), -5, 53]);
  if (id === 3) {
    const keys = [53];
    for (const [select, left, up] of [[42, 77, 103], [48, 69, 95], [35, 23, 49]])
      keys.push(select, ...Array(left).fill(52), ...Array(up).fill(50));
    return taps([...keys, -16]);
  }
  if (id === 4) return taps([53, 56, 54, 50, 50, 50, 54, 50, 53, 53]);
  if (id === 5) return taps([53, 50, 50, 50, 50, 54, 56, 56, 54, 56, 56, 56, 56, 53, 53]);
  throw new Error('Unreviewed cycle mini');
}

export function firstEndingActions(route, context) {
  assert.equal(sha(JSON.stringify(route.map(({ n, mapId, action, world, inv }) => ({ n, mapId, action, world, inv })))), ENDING_INPUT_SHA256);
  return route.map(p => {
    const a = p.action, out = { id: String(p.n) };
    if (a.mini !== undefined) return { ...out, mini: a.mini, ops: cycleMiniPlan(a.mini) };
    const slot = item => { const i = p.inv.indexOf(item); assert.ok(i >= 0 && i <= 3); return Array(i).fill(54); };
    if (a.combine) out.keys = [-16, 53, ...slot(a.combine[0]), 53, 54, 53, ...slot(a.combine[1]), 53, 53, -16, -16];
    else if (a.disassemble !== undefined) out.keys = [-16, 53, ...slot(a.disassemble), 53, 56, 53, 53, 53, -16, -16];
    else if (a.transferRow !== undefined) {
      assert.equal(p.n, 114); assert.equal(a.transferRow, 14);
      // Actual earned web candidates are separately asserted and CPU-observed:
      // [4,14]. Down once selects row14; no character flags are supplied.
      out.keys = [-16, 53, ...slot(a.use), 53, 56, 54, 53, 56, 53];
    } else if (a.use !== undefined) out.keys = [-16, 53, ...slot(a.use), 53, 53];
    else if (a.clear) { assert.equal(p.n, 135); out.keys = [49]; }
    if (a.edge !== undefined) {
      assert.equal(p.n, 149); assert.equal(a.edge, 2);
      const d = context.imageDimensions[context.mapsJson.maps.find(x => x.id === p.mapId).imageId];
      assert.deepEqual(d, { w: 230, h: 206 }); out.world = [115, 196];
    } else if (p.world) {
      out.world = [Math.floor(p.world.x), Math.floor(p.world.y)];
      const d = context.imageDimensions[context.mapsJson.maps.find(x => x.id === p.mapId).imageId];
      // Historical browser-route points include the cursor's visible margin.
      // Choose reviewed in-bounds points for BOTH executions; never normalize
      // original CPU readback or silently clamp unknown future route inputs.
      if ([108, 110, 129].includes(p.n)) {
        assert.deepEqual(d, { w: 206, h: 206 });
        assert.equal(p.mapId, p.n === 129 ? 21 : 19);
        assert.deepEqual(out.world, p.n === 129 ? [198, 103] : [203, 46]);
        out.world[0] = 196;
      }
      assert.ok(out.world[0] >= 4 && out.world[0] <= d.w - 10
        && out.world[1] >= 4 && out.world[1] <= d.h - 10, `Unreviewed cursor bounds at ${p.n}`);
    }
    assert.ok(out.keys || out.world); return out;
  });
}

export function nativeCycleContract(bytes) {
  const n = readReviewedNative(bytes), word = a => n.read(a, 4).readUInt32LE();
  const branch = (a, target) => { const w = word(a); assert.equal((w >>> 25) & 7, 5);
    assert.equal((a + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const [key, target] of [[42, 0x54b88], [48, 0x54bc0], [35, 0x54c38], [52, 0x54bf0], [50, 0x54c50], [-16, 0x54c20]])
    branch(0x54474 + (key + 16) * 4, target);
  branch(0x3d7cc + (49 + 16) * 4, 0x3da40);
  branch(0x3da40, 0x3b5b4); branch(0x3da48, 0x2fd94);
  assert.deepEqual([...n.read(0x6e6a4, 7)], [104, 105, 106, 107, 108, 109, 109]);
  return { guest_sha256: n.sha256, clear_use_key: 49, slate_layer_keys: [42, 48, 35],
    puzzle_cell_keys: '49..57 => cell0..8; -5 answer check',
    reviewed: [[0x5288c, 0x5288c + 164], [0x52930, 0x53040], [0x53860, 0x538d4],
      [0x53c10, 0x53f20], [0x53f20, 0x540ac], [0x54234, 0x54e70], [0x55864, 0x56504],
      [0x3d784, 0x3da74], [0x3ddf0, 0x3e760]].map(([address, end]) => ({ address, size: end - address, sha256: sha(n.read(address, end - address)) })) };
}

function bankShape(b, schema = STORY_BANKS) {
  assert.deepEqual(Object.keys(b).sort(), Object.keys(schema).sort());
  for (const [key, size] of Object.entries(schema)) assert.match(b[key], new RegExp(`^[0-9a-f]{${size * 2}}$`));
}
export function nativeCycleMini(v) {
  bankShape(v.snapshot.banks); assert.ok(Number.isInteger(v.key_code));
  if (v.id === -1) { assert.equal(v.info, null); assert.equal(v.data, null); return { alive: false }; }
  assert.ok([1, 2, 3, 4, 5].includes(v.id));
  const sizes = { 1: [392, 165], 2: [10, 10], 3: [26, 26], 4: [8, 7], 5: [8, 7] };
  for (const [r, [size, captured]] of [[v.info, [24, 13]], [v.data, sizes[v.id]]]) {
    assert.ok(r && Number.isSafeInteger(r.pointer) && r.pointer >= 0x30000000 && r.pointer + size <= 0x3c000000);
    assert.equal(r.allocation_size, size); assert.match(r.hex, new RegExp(`^[0-9a-f]{${captured * 2}}$`));
  }
  const info = Buffer.from(v.info.hex, 'hex'), d = Buffer.from(v.data.hex, 'hex');
  const out = { alive: true, id: v.id, popup: info.readInt8(12) }; assert.ok([-1, 0, 2, 3].includes(out.popup));
  if (v.id === 1) {
    out.selected = d[0]; assert.ok(out.selected < 6);
    out.heat = Array.from({ length: 6 }, (_, i) => Number(d.readBigInt64LE(8 + i * 8)));
    out.stages = Array.from({ length: 6 }, (_, i) => d.readInt8(158 + i));
    out.delay = Array.from({ length: 6 }, (_, i) => Number(d.readBigInt64LE(56 + i * 8)));
    assert.ok(out.heat.every(h => Number.isInteger(h) && h >= 0 && h <= 4000));
    assert.ok(out.stages.every(s => [-1, 0, 1, 2].includes(s)) && out.delay.every(s => [0, 3000, 10000].includes(s)));
  } else if (v.id === 2) {
    out.board = [...d.subarray(0, 9)]; assert.deepEqual([...out.board].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 99]);
  } else if (v.id === 3) {
    out.selectedLayer = d[0]; assert.ok(out.selectedLayer < 3);
    out.positions = [0, 1, 2].map(i => ({ x: d.readInt16LE(2 + i * 2), y: d.readInt16LE(8 + i * 2) }));
    out.limits = [0, 1, 2].map(i => ({ x: d.readInt16LE(14 + i * 2), y: d.readInt16LE(20 + i * 2) }));
  } else {
    out.selectedDigit = d[0]; out.digits = [...d.subarray(1, 4)];
    assert.ok(out.selectedDigit < 3 && out.digits.every(x => x < 10));
  }
  return out;
}
export function webCycleMini(mini) {
  const s = mini.snapshot(); if (s.result) return { alive: false };
  const out = { alive: true, id: s.id, popup: s.popup };
  for (const key of ['selected', 'heat', 'stages', 'board', 'selectedLayer', 'positions', 'limits', 'selectedDigit', 'digits'])
    if (s[key] !== undefined) out[key] = s[key];
  if (s.id === 1) out.delay = s.decayDelay;
  return out;
}

export function replayCycleMini(m, id, ops, { stepMs = 55, initialMs = 100000, slateLimits } = {}) {
  assert.deepEqual(ops, cycleMiniPlan(id));
  const mini = new m.mini.MiniGameSession({ id, ...(id === 3 ? { slateLimits } : {}) }), steps = [];
  let now = initialMs;
  // Guest boundary (phase 108): Initialize in Process, then Render, before the
  // first KeyPressed. didRender is that render acknowledgement (no clock
  // tick): ID1 derived stages become the post-render [-1,…] entry state.
  mini.didRender();
  const entry = webCycleMini(mini);
  for (const op of ops) {
    const row = { op, before: webCycleMini(mini), ticks: [] }, key = op.key;
    assert.equal(mini.peekResult(), null);
    if (mini.popup !== -1) { assert.ok([53, -5, -16].includes(key)); mini.dispatch({ type: 'confirm' }); }
    else if (id === 1) {
      if (key === 53) mini.dispatch({ type: 'press', index: mini.selected, atMs: now });
      else {
        const direction = { 50: 'up', 52: 'left', 54: 'right', 56: 'down' }[key]; assert.ok(direction);
        const a = m.cycleInput.steamKeyAction({ key: `Arrow${direction[0].toUpperCase()}${direction.slice(1)}` });
        assert.equal(a.kind, 'move'); mini.dispatch({ type: 'select', index: m.mini.wallMove(mini.selected, a.direction) });
      }
    } else if (id === 2) {
      // S24-06: op keys are the certified native codes ('1'..'9' = cells
      // 0..8, seen by the Python CPU validator); the browser adapter
      // addresses cells by PC-numpad position, so translate each digit.
      const nativeCell = key - 49;
      const digit = key === -5 ? 'Enter' : String.fromCharCode(((2 - Math.floor(nativeCell / 3)) * 3 + (nativeCell % 3)) + 49);
      const a = m.cycleInput.puzzleKeyAction({ key: digit }); assert.ok(a);
      mini.dispatch(a.kind === 'confirm' ? { type: 'confirm' } : { type: 'move', cell: a.cell });
    } else if (id === 3) {
      const direction = { 50: 'ArrowUp', 52: 'ArrowLeft', 54: 'ArrowRight', 56: 'ArrowDown' }[key];
      const a = m.cycleInput.slateKeyAction({ key: key === -16 ? 'Escape' : direction ?? String.fromCharCode(key) }); assert.ok(a);
      if (a.kind === 'exit') mini.dispatch({ type: 'exit' });
      else if (a.kind === 'layer') mini.dispatch({ type: 'selectLayer', layer: a.layer });
      else { assert.equal(a.kind, 'move'); mini.dispatch({ type: 'slateMove', layer: mini.selectedLayer, direction: a.direction, heldMs: 0 }); }
    } else {
      if (key === 53) mini.dispatch({ type: 'confirm' });
      else if ([52, 54].includes(key)) mini.dispatch({ type: 'selectDigit', index: Math.max(0, Math.min(2, mini.selectedDigit + (key === 52 ? -1 : 1))) });
      else { assert.ok([50, 56].includes(key)); mini.dispatch({ type: 'digit', index: mini.selectedDigit, dir: key === 50 ? 'up' : 'down' }); }
    }
    for (let frame = 0; frame < op.frames; frame++) { now += stepMs; mini.tick(now); mini.didRender(); row.ticks.push(webCycleMini(mini)); }
    // Guest sends MiniGame_KeyReleased for every OK op whose last render is
    // still live (validateCycleSuffix: rendered.id !== -1), including after
    // the instruction popup is dismissed and after the success popup opens.
    // Deliver it through the session API with keyRelease:true so the
    // session's own B42 policy decides: strict stamps the selected cell even
    // with no hold, patched stamps only a live/abandoned hold. Never release
    // after exit (a completed session rejects further actions); non-OK keys
    // carry no session stamp in the guest either.
    if (id === 1 && key === 53 && mini.peekResult() === null)
      mini.dispatch({ type: 'release', atMs: now, keyRelease: true });
    row.after = webCycleMini(mini); steps.push(row);
  }
  const result = mini.takeResult(); assert.equal(result?.outcome, id === 3 ? 'return' : 'success'); assert.equal(mini.takeResult(), null);
  return { entry, steps, result, elapsed_ms: now - initialMs };
}

export function replayWebCycle(m, corpus, job, firstRoute, endingRoute, slateLimits) {
  assert.deepEqual(job.actions, firstEndingActions(endingRoute, m.originalContext));
  let s; const wall = replayWebWall(m, corpus, job.wall, firstRoute, value => { s = value; });
  const seal = sha(JSON.stringify(wall)), instructions = [], maps = [], phases = [], menu = [], minis = [], trace = [];
  let phase, capture = false, transfer = null;
  const execute = s.execute.bind(s), enter = s.enterMap.bind(s), inspect = s.inspect.bind(s);
  const menuSnapshot = () => ({ phase, banks: projectStoryBanks(s), cursor_type: s.game.cursorType,
    selected_cursor: s.game.useCursorIdx, ...(transfer ? { transfer } : {}) });
  s.execute = (f, i) => { instructions.push({ phase, site: { map: s.mapId, chunk: f.id, offset: i.offset, opcode: i.opcode, operands: [...i.operands] } }); return execute(f, i); };
  s.enterMap = id => { maps.push(id); return enter(id); };
  s.inspect = (...args) => { if (capture) { menu.push(menuSnapshot()); capture = false; } return inspect(...args); };
  for (const [i, p] of endingRoute.entries()) {
    phase = String(p.n); const a = job.actions[i], start = instructions.length;
    assert.deepEqual(s.game.itemSlots, p.inv); assert.equal(s.mapId, p.mapId);
    let action;
    if (a.mini !== undefined) {
      assert.deepEqual(s.pendingRequest, { type: 'minigame', id: a.mini }); assert.equal(s.wait, 'minigame');
      const mini = replayCycleMini(m, a.mini, a.ops, { slateLimits }); minis.push({ phase, id: a.mini, ...mini }); s.resolveMinigame(mini.result);
    } else {
      transfer = null; capture = !!a.keys && !!a.world;
      if (p.action.transferRow !== undefined) {
        const row = p.action.transferRow;
        transfer = { row, profile: m.catalog.getCharacterProfile(m.catalogs, row), rows: Array.from({ length: 25 }, (_, r) => r).filter(r => m.state.getSwitchChar(s.game, r) === 1) };
        assert.deepEqual(transfer.rows, [4, 14]);
      }
      const world = a.world && { x: a.world[0], y: a.world[1] };
      if (p.action.edge !== undefined) {
        s.moveCursorImmediate(world.x, world.y, 'audit-coordinate-input'); assert.deepEqual(s.game.cursor, world);
        assert.equal(m.actions.eligibleRoomEdge(s.snapshot()), 2); action = m.actions.tryRoomEdge(s, s.snapshot()); assert.equal(action.dispatched, true);
      } else action = applyStoryAction(m, s, { ...p, world });
      assert.equal(capture, false);
      if (a.keys && !world) menu.push(menuSnapshot());
    }
    drainStory(s, [], trace, true); assert.notEqual(s.wait, 'select');
    const target = a.mini !== undefined ? 'room' : phase === '155' ? 'ending' : ['108', '117', '133', '136', '152'].includes(phase) ? 'mini' : 'room';
    if (target === 'room') assert.ok(m.actions.isRoomIdle(s.snapshot()));
    else assert.equal(s.wait, target === 'mini' ? 'minigame' : 'gameover');
    phases.push({ id: phase, target, map: s.mapId, banks: projectLiveStoryBanks(s), instruction_start: start,
      instruction_end: instructions.length, hit: action?.hit ?? null, edge: p.action.edge ?? null, pending: plain(s.pendingRequest) });
  }
  assert.equal(s.mapId, 109); assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 1 });
  assert.equal(sha(JSON.stringify(wall)), seal);
  return { wall, instructions, maps, phases, menu, minis, trace };
}

export function cycleWallView(n) {
  assert.equal(n.schema_version, 1); assert.equal(n.kind, 'original-arm-earned-first-ending');
  assert.equal(n.status, 'FIRST_ENDING_BOUNDARY_REACHED'); assert.equal(n.error, null);
  const b = n.wall_boundary; assert.ok(b && b.counts); assert.deepEqual(Object.keys(b.counts).sort(), [...ARRAYS].sort());
  const out = { ...n, kind: 'original-arm-earned-wall-story', status: 'WALL_STORY_BOUNDARY_REACHED', job: n.job.wall, host_trace: b.host_trace, script_buffers: {} };
  for (const key of ARRAYS) { assert.ok(Number.isInteger(b.counts[key]) && b.counts[key] >= 0 && b.counts[key] <= n[key].length); out[key] = n[key].slice(0, b.counts[key]); }
  assert.deepEqual(b.state, out.phases.at(-1).snapshot);
  assert.deepEqual(b.script_buffer_keys, [...new Set(out.instructions.map(i => i.buffer_sha256))].sort());
  for (const key of b.script_buffer_keys) out.script_buffers[key] = n.script_buffers[key];
  assert.equal(b.host_trace.budget, n.host_trace.budget); assert.ok(b.host_trace.total < n.host_trace.total);
  return out;
}

export function compareCycleMini(nativeSteps, web) {
  assert.equal(nativeSteps.length, web.steps.length); const differences = [], rows = [];
  const equal = (at, a, b) => { if (!same(a, b)) differences.push({ at, native: a, web: b }); };
  for (const [i, r] of nativeSteps.entries()) {
    const w = web.steps[i]; assert.deepEqual(r.op, w.op); assert.equal(r.ticks.length, r.op.frames);
    const before = nativeCycleMini(r.before), after = nativeCycleMini(r.after), ticks = r.ticks.map(t => nativeCycleMini(t.rendered));
    equal(`${i}-before`, before, w.before); ticks.forEach((t, j) => equal(`${i}-render-${j}`, t, w.ticks[j])); equal(`${i}-after`, after, w.after);
    rows.push({ index: i, op: r.op, before, after, rendered: ticks });
  }
  return { keys: rows.length, frames: rows.reduce((a, r) => a + r.op.frames, 0), differences, rows };
}

export function validateCycleSuffix(n, job) {
  assert.deepEqual(n.job, job); assert.deepEqual(n.runtime_before, n.runtime_after);
  assert.equal(job.heap_limit_bytes, 0xc000000);
  for (const h of [n.heap_before, n.heap_after]) {
    assert.equal(h.allocator, 'monotonic-bump-no-reuse'); assert.equal(h.base, 0x30000000); assert.equal(h.limit_bytes, job.heap_limit_bytes);
    assert.ok(Number.isInteger(h.used_bytes) && h.used_bytes > 0 && h.used_bytes <= h.limit_bytes && h.used_bytes % 16 === 0);
    assert.equal(h.free_bytes, h.limit_bytes - h.used_bytes); assert.ok(Number.isInteger(h.allocation_count) && h.allocation_count > 0);
  }
  assert.ok(n.heap_after.used_bytes > n.heap_before.used_bytes);
  const b = n.wall_boundary, bounds = job.wall.prefix;
  assert.deepEqual(job.actions.map(a => a.id), Array.from({ length: 52 }, (_, i) => String(i + 104)));
  assert.deepEqual(b.state, n.phases[b.counts.phases - 1].snapshot); assert.equal(b.state.state.map, 19); assert.ok(nativeStoryIdle(b.state.state));
  let ci = b.counts.calls, oi = b.counts.observations, fi = b.counts.frames, ii = b.counts.inputs,
    ki = b.counts.key_steps, mi = 0, ei = 0, instruction = b.counts.instructions;
  let frame = b.state.state.frame, clock = b.state.state.clock_ms, phase;
  const contexts = new Map(), phaseRows = n.phases.slice(b.counts.phases); assert.equal(phaseRows.length, 52);
  const call = (name, args = []) => {
    contexts.set(ci, { phase, frame, clock_ms: clock });
    const c = n.calls[ci++], o = n.observations[oi++]; assert.ok(c && o, `Missing ${phase}:${name}`);
    assert.equal(c.name, name); assert.deepEqual(c.args, args); assert.equal(c.at_ms, clock);
    assert.equal(c.instruction_limit, 0); assert.equal(c.timeout_ms, 30000); assert.equal(c.pc, 0x200ff000);
    assert.deepEqual(o, { call: name, r0: c.args_at_return[0] }); return o.r0;
  };
  const advance = () => { clock += bounds.step_ms; assert.deepEqual(n.observations[oi++], { clock_ms: clock }); };
  const state = s => { assert.equal(s.phase, phase); assert.equal(s.frame, frame); assert.equal(s.clock_ms, clock); assert.equal(s.skip, 0); };
  const snap = s => { state(s.state); bankShape(s.banks); };
  const mini = s => { snap(s.snapshot); return nativeCycleMini(s); };
  const rephase = s => ({ ...s, state: { ...s.state, phase } });
  let previous = b.state;
  for (const [index, action] of job.actions.entries()) {
    phase = action.id; previous = rephase(previous); const phaseStart = frame;
    if (action.mini !== undefined) {
      assert.deepEqual(action.ops, cycleMiniPlan(action.mini));
      const entry = n.mini_entries[ei - 1]; assert.equal(entry.value.id, action.mini);
      let prev = { ...entry.value, snapshot: rephase(entry.value.snapshot) };
      for (const op of action.ops) {
        const r = n.cycle_steps[mi++]; assert.equal(r.phase, phase); assert.deepEqual(r.op, op); assert.equal(r.call_start, ci);
        assert.deepEqual(r.before, prev); assert.equal(r.before.id, action.mini); assert.equal(r.before.snapshot.state.key, 'MiniGame_KeyPressed');
        mini(r.before); assert.equal(r.before.key_code, -9999);
        assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'mini-held-key', ...op });
        call('MainFrame_KeyPressed', [op.key]);
        assert.deepEqual(r.pressed, { ...r.before, key_code: op.key });
        assert.equal(r.ticks.length, op.frames); let last = r.pressed;
        for (const t of r.ticks) {
          advance(); call('MainFrame_Process');
          const expected = { ...last, snapshot: { ...last.snapshot, state: { ...last.snapshot.state, frame, clock_ms: clock } } };
          assert.deepEqual(t.processed, expected); mini(t.processed);
          call('MainFrame_Render'); mini(t.rendered); last = t.rendered; frame++;
        }
        call('MainFrame_KeyReleased', [op.key]); mini(r.after); assert.equal(r.call_end, ci);
        assert.deepEqual(r.after.snapshot, { ...last.snapshot, state: { ...last.snapshot.state, frame } });
        assert.equal(r.after.id, last.id); assert.deepEqual(r.after.info, last.info);
        if (r.after.id === -1) { assert.deepEqual(r.after.data, last.data); assert.equal(r.after.key_code, last.key_code); }
        else {
          assert.equal(r.after.key_code, -9999);
          if (action.mini !== 1) assert.deepEqual(r.after.data, last.data);
          else {
            const a = nativeCycleMini(last), z = nativeCycleMini(r.after);
            for (const field of ['selected', 'heat', 'stages', 'popup']) assert.deepEqual(z[field], a[field]);
            const delays = [...a.delay]; if (op.key === 53) delays[a.selected] = a.stages[a.selected] === 2 ? 10000 : 3000;
            assert.deepEqual(z.delay, delays);
          }
        }
        prev = r.after;
      }
      previous = prev.snapshot;
    } else {
      assert.ok(nativeStoryIdle(previous.state));
      for (const key of action.keys ?? []) {
        const r = n.key_steps[ki++]; assert.equal(r.phase, phase); assert.equal(r.key, key);
        snap(r.before); bankShape(r.before.menu, STORY_MENU_BANKS); assert.equal(call('Cursor_getCursorType'), r.before.cursor_type);
        assert.deepEqual({ state: r.before.state, banks: r.before.banks }, previous);
        assert.ok(['GameFrame_KeyPressed', 'GMenuFrame_KeyPressed', 'ItemMenu_KeyPressed', 'CharSelMenu_KeyPressed'].includes(r.before.state.key));
        assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'menu-key', key });
        call('MainFrame_KeyPressed', [key]); advance(); call('MainFrame_Process'); call('MainFrame_Render'); call('MainFrame_KeyReleased', [key]); frame++;
        snap(r.after); bankShape(r.after.menu, STORY_MENU_BANKS); assert.equal(call('Cursor_getCursorType'), r.after.cursor_type);
        previous = { state: r.after.state, banks: r.after.banks };
      }
      assert.ok(nativeStoryIdle(previous.state));
      if (action.world) {
        assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'inspect-world', world: action.world });
        call('Cursor_moveDirectX', [action.world[0]]); call('Cursor_moveDirectY', [action.world[1]]);
        const world = [call('getCursorX'), call('getCursorY')]; assert.deepEqual(world, action.world);
        call('Cursor_CheckMapEdge'); call('Cursor_CheckObject');
        const selected = call('Cursor_getCurEvtNum'), edge = call('Cursor_GetCurCanMoveEdge'); call('Cursor_doingOkKey');
        assert.deepEqual(phaseRows[index].actual_world, world); assert.equal(phaseRows[index].selected_event, selected); assert.equal(phaseRows[index].can_move_edge, edge);
      }
    }
    const p = phaseRows[index], target = phase === '155' ? 'ending' : ['108', '117', '133', '136', '152'].includes(phase) ? 'mini' : 'room';
    assert.equal(p.id, phase); assert.equal(p.target, target); assert.equal(p.instruction_start, instruction);
    assert.ok(Number.isInteger(p.frames) && p.frames >= 0 && p.frames <= bounds.max_frames);
    for (let tick = 0; tick <= p.frames; tick++) {
      const s = n.frames[fi++]; state(s);
      if (action.mini !== undefined && tick === 0) assert.deepEqual(s, previous.state);
      if (tick === p.frames) {
        if (target === 'room') assert.ok(nativeStoryIdle(s));
        else if (target === 'mini') { assert.equal(s.key, 'MiniGame_KeyPressed'); assert.equal(s.render, 'MiniGame_Render'); assert.equal(s.process, 'MainFrame_Null'); }
        else assert.ok(['GameOver_Render', 'GameOver_RenderSky'].includes(s.render));
        assert.deepEqual(s, p.snapshot.state); bankShape(p.snapshot.banks); break;
      }
      assert.ok(!nativeStoryIdle(s) && s.key !== 'MiniGame_KeyPressed' && !s.key.startsWith('GameOver_'));
      if (s.key === 'EventMgr_KeyPressed') {
        assert.equal(call('EventMgr_isSelectPopup'), 0);
        if (tick % bounds.confirm_every === 0) {
          const talk = call('EventMgr_isTalkState'), popup = call('EventMgr_isNtPopup'); assert.ok([0, 1].includes(talk) && [0, 1].includes(popup));
          if (talk || popup) { assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'confirm-dialogue-or-popup', talk, popup }); call('MainFrame_KeyPressed', [53]); call('MainFrame_KeyReleased', [53]); }
        }
      }
      advance(); call('MainFrame_Process'); call('MainFrame_Render'); frame++;
    }
    if (target === 'mini') { const entry = n.mini_entries[ei++]; assert.equal(entry.phase, phase); mini(entry.value); assert.deepEqual(entry.value.snapshot, p.snapshot); }
    assert.ok(Number.isInteger(p.instruction_end) && p.instruction_end >= instruction);
    for (const i of n.instructions.slice(instruction, p.instruction_end)) { assert.equal(i.phase, phase); assert.ok(i.frame >= phaseStart && i.frame <= frame); }
    instruction = p.instruction_end; previous = p.snapshot;
  }
  assert.equal(ci, n.calls.length); assert.equal(oi, n.observations.length); assert.equal(fi, n.frames.length); assert.equal(ii, n.inputs.length);
  assert.equal(ki, n.key_steps.length); assert.equal(mi, n.cycle_steps.length); assert.equal(ei, n.mini_entries.length); assert.equal(instruction, n.instructions.length);
  const seen = n.observed_calls.slice(b.counts.observed_calls), names = new Set([...MINI_WATCHES, ...ENDING_WATCHES,
    ...n.observed_calls.slice(0, b.counts.observed_calls).map(c => c.name)]);
  let lastCall = b.counts.calls;
  for (const c of seen) {
    assert.ok(names.has(c.name), `Unreviewed watched call ${c.name}`); assert.ok(Number.isInteger(c.driver_call_index) && c.driver_call_index >= lastCall); lastCall = c.driver_call_index;
    assert.deepEqual({ phase: c.phase, frame: c.frame, clock_ms: c.clock_ms }, contexts.get(c.driver_call_index));
  }
  const pick = name => seen.filter(c => c.name === name);
  assert.deepEqual(pick('MiniGame_LoadMiniGame').map(c => [c.phase, c.args[0]]), [['108', 1], ['117', 2], ['133', 3], ['136', 4], ['152', 5]]);
  assert.equal(pick('MiniGame_Initialize').length, 5); assert.equal(pick('MiniGame_Finalize').length, 5);
  assert.deepEqual(pick('MiniGame_ExitMiniGame').map(c => [c.phase, c.args[0]]), [['109', 1], ['118', 1], ['134', 0], ['137', 1], ['153', 1]]);
  for (const c of pick('MiniGame_ExitMiniGame')) {
    const r = n.cycle_steps.filter(x => x.phase === c.phase).at(-1); assert.equal(c.driver_call_index, r.call_end - 2); assert.equal(n.calls[c.driver_call_index].name, 'MainFrame_Render');
  }
  assert.deepEqual(pick('MiniGame_KeyPressed').map(c => [c.driver_call_index, c.args[0]]), n.cycle_steps.map(r => [r.call_start, r.op.key >>> 0]));
  assert.deepEqual(pick('MiniGame_KeyReleased').map(c => c.driver_call_index), n.cycle_steps.filter(r => r.ticks.at(-1).rendered.id !== -1).map(r => r.call_end - 1));
  assert.deepEqual(pick('GameOver_OnMsgOpen').map(c => [c.phase, c.args[0]]), [['155', 1]]); assert.equal(pick('GameOver_load').length, 1);
  assert.equal(Object.values(n.host_trace.by_name).reduce((a, v) => a + v, 0), n.host_trace.total);
  assert.ok(n.host_trace.total <= n.host_trace.budget); assert.match(n.host_trace.ordered_sha256, /^[0-9a-f]{64}$/);
  return { calls: ci - b.counts.calls, frames: frame - b.state.state.frame, actions: 52, mini_keys: mi, mini_games: ei,
    instructions: instruction - b.counts.instructions, heap: n.heap_after,
    exits: pick('MiniGame_ExitMiniGame'), ending_open: pick('GameOver_OnMsgOpen')[0] };
}

export function compareCycleStory(m, corpus, n, web, job) {
  const wall = compareWallStory(m, corpus, cycleWallView(n), web.wall, job.wall);
  const suffix = validateCycleSuffix(n, job), mapped = mapNativeStoryInstructions(m, corpus, n), differences = [];
  const equal = (field, a, b) => { if (!same(a, b)) differences.push({ field, native: a, web: b }); };
  const rows = n.phases.slice(n.wall_boundary.counts.phases).map((p, i) => {
    const w = web.phases[i], actual = mapped.slice(p.instruction_start, p.instruction_end).map(r => r.site),
      expected = web.instructions.slice(w.instruction_start, w.instruction_end).map(r => r.site), bankDifferences = [];
    equal(`${p.id}-map`, p.snapshot.state.map, w.map); equal(`${p.id}-instructions`, actual, expected);
    for (const [key, value] of Object.entries(w.banks)) {
      const raw = p.snapshot.banks[key], native = key === '_switchMap' ? raw.slice(0, 16) : raw;
      if (native !== value) bankDifferences.push({ field: key, native, web: value });
    }
    assert.match(p.snapshot.banks._switchMap.slice(16), /^0{104}$/);
    const nativeSelected = p.actual_world ? p.selected_event | 0 : null;
    if (p.actual_world) {
      // A recorded web miss (hit:null) must face the guest's -999 selection:
      // equal only when the guest also selected nothing (negative), never by
      // substituting the guided plan event.
      const selectedOk = w.hit ? nativeSelected === w.hit.eventId : nativeSelected < 0;
      if (!selectedOk) equal(`${p.id}-selected-event`, nativeSelected, w.hit?.eventId ?? null);
      equal(`${p.id}-edge`, p.can_move_edge, w.edge === 2 ? 1 : 0);
    }
    return { id: p.id, map: w.map, target: w.target, native_instructions: actual.length, web_instructions: expected.length,
      native_selected_event: nativeSelected, web_hit: w.hit ?? null,
      instruction_sequence_equal: same(actual, expected), banks_compared: 12, bank_differences: bankDifferences };
  });
  const minis = web.minis.map(w => ({ phase: w.phase, id: w.id, ...compareCycleMini(n.cycle_steps.filter(r => r.phase === w.phase), w) }));
  const menu = web.menu.map(w => {
    const r = n.key_steps.filter(k => k.phase === w.phase).at(-1).after, ds = [];
    for (const [key, value] of Object.entries(w.banks)) {
      const actual = key === '_switchMap' ? r.banks[key].slice(0, 16) : r.banks[key];
      if (actual !== value) ds.push({ field: key, native: actual, web: value });
    }
    for (const [key, value] of [['cursor_type', r.cursor_type], ['selected_cursor', Buffer.from(r.menu._iSelCursorIdx, 'hex').readInt32LE()]])
      if (value !== w[key]) ds.push({ field: key, native: value, web: w[key] });
    return { phase: w.phase, differences: ds };
  });
  const loads = n.observed_calls.slice(n.wall_boundary.counts.observed_calls).filter(c => c.name === 'onMsgLoadMap').map(c => c.args[0]);
  equal('map-loads', loads, web.maps);
  return { wall, suffix, rows, minis, menu, transfers: compareStoryTransfers(n, web), differences,
    unique_native_sites: new Set(mapped.map(r => JSON.stringify(r.site))).size,
    suffix_mapped: mapped.slice(n.wall_boundary.counts.instructions),
    bank_differences: rows.reduce((a, r) => a + r.bank_differences.length, 0), native_suffix_map_loads: loads,
    structural_equal: wall.structural_equal && differences.length === 0 };
}

export function runNativeCycle(root, job, output, { component = false, onProgress = null } = {}) {
  assert.ok(!existsSync(output));
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  return new Promise((done, reject) => {
    const child = spawn(python, [resolve(HERE, 'rop1_native_cycle_cpu.py'), '--root', root, '--output', output, ...(component ? ['--component'] : [])],
      { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let stderr = '', stdout = '';
    child.stdout.on('data', x => { stdout += x; const lines = stdout.split(/\r?\n/); stdout = lines.pop();
      for (const line of lines) { let event; try { event = JSON.parse(line); } catch { continue; } if (onProgress) onProgress(event); } });
    child.stderr.on('data', x => { stderr += x; }); child.on('error', reject); child.stdin.on('error', reject);
    child.on('close', code => {
      if (!existsSync(output)) return reject(new Error(`Cycle CPU did not save evidence (${code}): ${stderr}`));
      const n = JSON.parse(readFileSync(output)); if (code || n.error) return reject(new Error(`Cycle CPU incomplete: ${n.error}; ${stderr}`)); done(n);
    }); child.stdin.end(JSON.stringify(job));
  });
}

async function main() {
  let root = process.cwd(), output; const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output'].includes(k) && !flags.has(k) && args[i + 1]); flags.add(k);
    if (k === '--root') root = resolve(args[++i]); else output = resolve(args[++i]); }
  assert.ok(output && !existsSync(output));
  const fingerprint = () => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
  const started = performance.now(), before = fingerprint(), files = objectRunnerFiles();
  const paths = ['tests/headless/first-chapter-data.mjs', 'tests/headless/fresh-ending1-data.mjs'].map(p => resolve(root, p));
  const plans = paths.map(p => ({ path: p, sha256: sha(readFileSync(p)) }));
  const route = plain((await import(pathToFileURL(paths[0]).href)).FIRST_CHAPTER_ROUTE), ending = plain((await import(pathToFileURL(paths[1]).href)).ENDING1_ROUTE);
  const m = await loadCycleModules(root), corpus = readVmCorpus(root, m);
  const contract = nativeCycleContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const geometry = readSlateGeometry(readPack1ApkMember(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), 'assets/data.vfs.mp3'));
  const jobs = [1, 4].map(confirm_every => ({ job: { wall: { prefix: { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every, host_call_limit: 80000000,
    actions: chapterApproachActions(route.slice(0, 101), m.originalContext) }, entry: plain(WALL_ENTRY), keys: wallKeys() },
    actions: firstEndingActions(ending, m.originalContext), heap_limit_bytes: 0xc000000 }, path: `${output}.native-${confirm_every}.json`, error: null }));
  for (const j of jobs) { assert.ok(!existsSync(j.path)); j.web = replayWebCycle(m, corpus, j.job, route, ending, geometry.limits); }
  await Promise.all(jobs.map(async j => { try {
    const n = await runNativeCycle(root, j.job, j.path, { onProgress: progress => console.log(JSON.stringify({ cadence: j.job.wall.prefix.confirm_every, ...progress })) });
    j.sha256 = sha(readFileSync(j.path)); j.runtime = n.runtime_before; j.comparison = compareCycleStory(m, corpus, n, j.web, j.job);
  } catch (e) { j.error = e.stack; }
  console.log(JSON.stringify({ cadence: j.job.wall.prefix.confirm_every, error: j.error, structural_equal: j.comparison?.structural_equal })); }));
  const after = fingerprint(), filesAfter = objectRunnerFiles(), sealed = before.fingerprint === after.fingerprint && same(files, filesAfter)
    && plans.every(p => sha(readFileSync(p.path)) === p.sha256);
  const compared = jobs.every(j => j.comparison && !j.error);
  const summary = { compared_jobs: jobs.filter(j => j.comparison).length, parallelism: 2,
    native_suffix_actions: jobs.reduce((a, j) => a + (j.comparison?.suffix.actions ?? 0), 0),
    native_suffix_instructions: jobs.reduce((a, j) => a + (j.comparison?.suffix.instructions ?? 0), 0),
    mini_keys: jobs.reduce((a, j) => a + (j.comparison?.suffix.mini_keys ?? 0), 0),
    structural_differences: jobs.reduce((a, j) => a + (j.comparison?.differences.length ?? 0), 0),
    bank_differences: jobs.reduce((a, j) => a + (j.comparison?.bank_differences ?? 0), 0),
    mini_sample_differences: jobs.reduce((a, j) => a + (j.comparison?.minis.reduce((b, x) => b + x.differences.length, 0) ?? 0), 0) };
  const status = !sealed || !compared ? 'INCOMPLETE' : 'FIRST_ENDING_REVIEW_FINISHED_WITH_DECLARED_DIFFERENCES';
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-owner-earned-first-ending', status, full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, runner_files_before: files, runner_files_after: filesAfter, sealed, plans, contract, geometry, jobs, summary,
    duration_ms: Math.round(performance.now() - started),
    limits: ['Original bootstrap/map105 and integer cursor APIs, not Android/title/OS input parity',
      'Same CPU earns155 route actions without restored checkpoints or supplied bank/mini outcomes',
      'Explicit192MiB monotonic host allocation; reported free/total memory follow this bound, not an Android device heap',
      'Web side is actual rule/VM/input-helper modules, not mounted app/controller/DOM or frame-identical scheduling',
      'Steam raw stage/delay differences are kept, including zero-heat fields; not all raw differences are observable game defects',
      'Ends at first ending owner load; no credit-screen acknowledgement, next-cycle restart, arbitrary branches or final-pixel/audio parity'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status, sealed, summary, duration_ms: result.duration_ms })); process.exitCode = status === 'INCOMPLETE' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
