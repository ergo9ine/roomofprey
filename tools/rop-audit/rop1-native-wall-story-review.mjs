#!/usr/bin/env node
// Original earned story -> wall owner keys -> success -> original room reload.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chapterApproachActions, replayWebStory, compareNativeStory, mapNativeStoryInstructions,
  projectStoryBanks, nativeStoryIdle, STORY_BANKS, STORY_MENU_BANKS } from './rop1-native-story-review.mjs';
import { applyStoryAction, drainStory } from './rop1-story-route-review.mjs';
import { loadMiniExitModules, readMiniExitContract } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
import { projectCheckpoint, checkpointReadback } from './rop1-save-profile-review.mjs';
import { sha } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function projectLiveStoryBanks(s) {
  // Read-only projection while a mini is pending; exportCheckpoint correctly
  // rejects non-idle sessions. This does not make or restore a save checkpoint.
  const b = projectCheckpoint(checkpointReadback(s, s.mapId, {})); delete b._mapToLoad;
  const hex = x => Buffer.from(x).toString('hex');
  return { ...b, _switchEnd: hex(s.exportProfile().endings), _useData: hex(s.game.useData), _idxEdgeMap: hex(s.game.edgeMap) };
}
export const WALL_ENTRY = { id: '102', keys: [-16, 53, 53, 53], world: [149, 54] };
export const MINI_WATCHES = ['MiniGame_LoadMiniGame', 'MiniGame_LoadRes', 'MiniGame_Initialize',
  'MiniGame_SetElementFunc', 'MiniGame_KeyPressed', 'MiniGame_KeyReleased', 'MiniGame_KeyProc',
  'MiniGame_Process', 'MiniGame_SetPop', 'MiniGame_ExitMiniGame', 'MiniGame_Finalize'];
export function wallKeys() {
  const keys = [53, 50, 52, -16];
  [[], [54], [56, 52], [54], [56, 52], [54]].forEach((move, i) => {
    keys.push(...move, ...Array(15).fill(53)); if (i === 0) keys.push(53);
  });
  return [...keys, 53];
}
export function nativeWallContract(bytes) {
  const n = readReviewedNative(bytes), word = a => n.read(a, 4).readUInt32LE();
  for (const [a, target] of [[0x54dbc, 0x542ac], [0x54ddc, 0x53c10], [0x54d2c, 0x5c6c0],
    [0x54684, 0x548e4], [0x5468c, 0x5492c], [0x54690, 0x54980], [0x54694, 0x54960], [0x5469c, 0x54908]]) {
    const w = word(a); assert.equal((w >>> 25) & 7, 5);
    assert.equal((a + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
  }
  assert.equal(n.read(0x6e66c + 2, 1)[0], 14);
  assert.equal(word(0x766b0 + word(0x54098)), 0x8bdf0); // _iKeyCode gate
  for (const [a, w] of [[0x55d24, 0xe5c13007], [0x55d48, 0xe5c13001], [0x54d3c, 0xe5c3200b]])
    assert.equal(word(a), w);
  return { exit: readMiniExitContract(bytes), reviewed: [[0x53ff0, 188], [0x53f20, 208],
    [0x542ac, 2780], [0x53c10, 784], [0x54d88, 120], [0x55ce4, 144]]
    .map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })) };
}

export function wallPrefixView(n) {
  assert.equal(n.schema_version, 1); assert.equal(n.kind, 'original-arm-earned-wall-story');
  assert.equal(n.status, 'WALL_STORY_BOUNDARY_REACHED'); assert.equal(n.error, null);
  const b = n.prefix_boundary; assert.ok(b && b.counts);
  const view = { ...n, kind: 'original-arm-stateful-story-owner-loop', status: 'STORY_BOUNDARIES_REACHED',
    job: n.job.prefix, host_trace: b.host_trace, script_buffers: {} };
  const names = ['calls', 'observations', 'observed_calls', 'instructions', 'frames', 'phases', 'inputs',
    'boot_banks', 'key_steps', 'resource_reads', 'storage_events', 'audio_events'];
  assert.deepEqual(Object.keys(b.counts).sort(), names.sort());
  for (const key of names) {
    assert.ok(Number.isInteger(b.counts[key]) && b.counts[key] >= 0 && b.counts[key] <= n[key].length);
    view[key] = n[key].slice(0, b.counts[key]);
  }
  assert.deepEqual(b.script_buffer_keys, [...new Set(view.instructions.map(i => i.buffer_sha256))].sort());
  for (const key of b.script_buffer_keys) view.script_buffers[key] = n.script_buffers[key];
  assert.deepEqual(b.state, view.phases.at(-1).snapshot);
  assert.equal(b.host_trace.budget, n.host_trace.budget); assert.ok(b.host_trace.total < n.host_trace.total);
  for (const [key, count] of Object.entries(b.host_trace.by_name)) assert.ok(n.host_trace.by_name[key] >= count);
  return view;
}

function banks(b, schema = STORY_BANKS) {
  assert.deepEqual(Object.keys(b).sort(), Object.keys(schema).sort());
  for (const [key, size] of Object.entries(schema)) assert.match(b[key], new RegExp(`^[0-9a-f]{${size * 2}}$`));
}
export function nativeWallProjection(v) {
  banks(v.snapshot.banks);
  if (v.id === -1) { assert.equal(v.info, null); assert.equal(v.wall, null); return { alive: false }; }
  assert.equal(v.id, 0);
  for (const [data, size, captured] of [[v.info, 24, 13], [v.wall, 68, 12]]) {
    assert.ok(data && Number.isSafeInteger(data.pointer) && data.pointer >= 0x30000000);
    assert.equal(data.allocation_size, size); assert.match(data.hex, new RegExp(`^[0-9a-f]{${captured * 2}}$`));
  }
  const info = Buffer.from(v.info.hex, 'hex'), wall = Buffer.from(v.wall.hex, 'hex');
  const popup = info.readInt8(12), counters = [...wall.subarray(2, 8)], selected = wall[1];
  assert.ok([-1, 0, 2, 3].includes(popup)); assert.ok(selected < 6 && counters.every(c => c <= 15));
  return { alive: true, id: 0, popup, selected, counters };
}

export function validateWallSuffix(n, job) {
  assert.deepEqual(n.job, job); assert.deepEqual(job.entry, WALL_ENTRY); assert.deepEqual(job.keys, wallKeys());
  assert.deepEqual(Object.keys(job).sort(), ['entry', 'keys', 'prefix']);
  const b = n.prefix_boundary, pjob = job.prefix;
  const prefixLast = n.phases[b.counts.phases - 1];
  assert.equal(prefixLast.id, '101'); assert.equal(prefixLast.snapshot.state.map, 17);
  assert.ok(nativeStoryIdle(prefixLast.snapshot.state));
  let ci = b.counts.calls, oi = b.counts.observations, fi = b.counts.frames, ii = b.counts.inputs,
    ki = b.counts.key_steps, instruction = b.counts.instructions;
  let frame = b.state.state.frame, clock = b.state.state.clock_ms, phase = '102';
  const contexts = new Map();
  const call = (name, args = []) => {
    contexts.set(ci, { phase, frame, clock_ms: clock });
    const c = n.calls[ci++], o = n.observations[oi++]; assert.ok(c && o, `Missing ${name}`);
    assert.equal(c.name, name); assert.deepEqual(c.args, args); assert.equal(c.at_ms, clock);
    assert.equal(c.instruction_limit, 0); assert.equal(c.timeout_ms, 30000); assert.equal(c.pc, 0x200ff000);
    assert.deepEqual(o, { call: name, r0: c.args_at_return[0] }); return o.r0;
  };
  const advance = () => { clock += pjob.step_ms; assert.deepEqual(n.observations[oi++], { clock_ms: clock }); };
  const check = s => { assert.equal(s.phase, phase); assert.equal(s.frame, frame); assert.equal(s.clock_ms, clock); assert.equal(s.skip, 0); };
  const menu = s => { check(s.state); banks(s.banks); banks(s.menu, STORY_MENU_BANKS); assert.equal(call('Cursor_getCursorType'), s.cursor_type); };
  let previous = { ...b.state, state: { ...b.state.state, phase } };
  for (const key of job.entry.keys) {
    const r = n.key_steps[ki++]; assert.equal(r.phase, phase); assert.equal(r.key, key);
    menu(r.before); assert.deepEqual({ state: r.before.state, banks: r.before.banks }, previous);
    assert.ok(['GameFrame_KeyPressed', 'GMenuFrame_KeyPressed', 'ItemMenu_KeyPressed'].includes(r.before.state.key));
    assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'menu-key', key });
    call('MainFrame_KeyPressed', [key]); advance(); call('MainFrame_Process'); call('MainFrame_Render'); call('MainFrame_KeyReleased', [key]); frame++;
    menu(r.after); previous = { state: r.after.state, banks: r.after.banks };
  }
  assert.ok(nativeStoryIdle(previous.state)); assert.equal(ki, n.key_steps.length);
  assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'inspect-world', world: job.entry.world });
  call('Cursor_moveDirectX', [149]); call('Cursor_moveDirectY', [54]);
  const world = [call('getCursorX'), call('getCursorY')]; assert.deepEqual(world, job.entry.world);
  call('Cursor_CheckMapEdge'); call('Cursor_CheckObject');
  const selected = call('Cursor_getCurEvtNum'), edge = call('Cursor_GetCurCanMoveEdge'); call('Cursor_doingOkKey');
  const entry = n.phases[b.counts.phases], exit = n.phases[b.counts.phases + 1];
  assert.equal(entry.id, phase); assert.deepEqual(entry.actual_world, world);
  assert.equal(entry.selected_event, selected); assert.equal(entry.can_move_edge, edge);
  const drain = (p, mini) => {
    assert.equal(p.id, phase); assert.equal(p.instruction_start, instruction);
    assert.ok(Number.isInteger(p.frames) && p.frames >= 0 && p.frames <= pjob.max_frames);
    const firstFrame = phase === '102' ? b.state.state.frame : n.wall_steps[0].before.snapshot.state.frame;
    for (let tick = 0; tick <= p.frames; tick++) {
      const s = n.frames[fi++]; check(s);
      if (tick === p.frames) {
        if (mini) { assert.equal(s.key, 'MiniGame_KeyPressed'); assert.equal(s.render, 'MiniGame_Render'); assert.equal(s.process, 'MainFrame_Null'); }
        else assert.ok(nativeStoryIdle(s));
        assert.deepEqual(s, p.snapshot.state); banks(p.snapshot.banks); break;
      }
      assert.ok(!nativeStoryIdle(s)); assert.ok(!['MiniGame_KeyPressed', 'GameOver_KeyPressed'].includes(s.key));
      if (s.key === 'EventMgr_KeyPressed') {
        assert.equal(call('EventMgr_isSelectPopup'), 0);
        if (tick % pjob.confirm_every === 0) {
          const talk = call('EventMgr_isTalkState'), popup = call('EventMgr_isNtPopup');
          assert.ok([0, 1].includes(talk) && [0, 1].includes(popup));
          if (talk || popup) {
            assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'confirm-dialogue-or-popup', talk, popup });
            call('MainFrame_KeyPressed', [53]); call('MainFrame_KeyReleased', [53]);
          }
        }
      }
      advance(); call('MainFrame_Process'); call('MainFrame_Render'); frame++;
    }
    assert.ok(Number.isInteger(p.instruction_end) && p.instruction_end >= instruction);
    for (const i of n.instructions.slice(instruction, p.instruction_end)) {
      assert.equal(i.phase, phase); assert.ok(i.frame >= firstFrame && i.frame <= frame);
    }
    instruction = p.instruction_end;
  };
  drain(entry, true); assert.deepEqual(n.wall_entry.snapshot, entry.snapshot); nativeWallProjection(n.wall_entry);
  phase = '103'; previous = { ...n.wall_entry, snapshot: { ...n.wall_entry.snapshot, state: { ...n.wall_entry.snapshot.state, phase } } };
  assert.equal(n.wall_steps.length, job.keys.length);
  const releaseWatches = [];
  for (const [index, key] of job.keys.entries()) {
    const r = n.wall_steps[index]; assert.equal(r.key, key); assert.equal(r.call_start, ci);
    assert.deepEqual(Object.keys(r.key_codes), ['before', 'pressed', 'processed', 'rendered', 'after']);
    assert.ok(Object.values(r.key_codes).every(Number.isInteger));
    assert.equal(r.key_codes.before, index ? n.wall_steps[index - 1].key_codes.after : n.wall_entry_key_code);
    assert.equal(r.key_codes.pressed, r.key_codes.before === -9999 ? key : r.key_codes.before);
    assert.equal(r.key_codes.processed, r.key_codes.pressed);
    assert.deepEqual(r.before, previous); check(r.before.snapshot.state); assert.equal(r.before.snapshot.state.key, 'MiniGame_KeyPressed');
    assert.deepEqual(n.inputs[ii++], { phase, frame, kind: 'mini-key', key });
    call('MainFrame_KeyPressed', [key]); assert.deepEqual(r.pressed, r.before);
    advance(); call('MainFrame_Process');
    assert.deepEqual(r.processed, { ...r.pressed, snapshot: { ...r.pressed.snapshot, state: { ...r.pressed.snapshot.state, clock_ms: clock } } });
    call('MainFrame_Render'); check(r.rendered.snapshot.state);
    releaseWatches.push(ci); call('MainFrame_KeyReleased', [key]); frame++;
    assert.deepEqual(r.after, { ...r.rendered, snapshot: { ...r.rendered.snapshot, state: { ...r.rendered.snapshot.state, frame } } });
    nativeWallProjection(r.before); nativeWallProjection(r.after); assert.equal(r.call_end, ci); previous = r.after;
  }
  assert.deepEqual(n.frames[fi], previous.snapshot.state); drain(exit, false);
  assert.equal(n.phases.length, b.counts.phases + 2); assert.equal(ci, n.calls.length); assert.equal(oi, n.observations.length);
  assert.equal(fi, n.frames.length); assert.equal(ii, n.inputs.length); assert.equal(instruction, n.instructions.length);
  const seen = n.observed_calls.slice(b.counts.observed_calls), oldNames = new Set(n.observed_calls.slice(0, b.counts.observed_calls).map(c => c.name));
  let prev = b.counts.calls;
  for (const c of seen) {
    assert.ok(MINI_WATCHES.includes(c.name) || oldNames.has(c.name), `Unreviewed watched call ${c.name}`);
    assert.ok(Number.isInteger(c.driver_call_index) && c.driver_call_index >= prev); prev = c.driver_call_index;
    assert.deepEqual({ phase: c.phase, frame: c.frame, clock_ms: c.clock_ms }, contexts.get(c.driver_call_index));
  }
  const pick = name => seen.filter(c => c.name === name);
  assert.equal(pick('MiniGame_LoadMiniGame').length, 1); assert.equal(pick('MiniGame_LoadMiniGame')[0].args[0], 0);
  assert.equal(pick('MiniGame_LoadMiniGame')[0].phase, '102');
  assert.equal(pick('MiniGame_Initialize').length, 1); assert.equal(pick('MiniGame_Finalize').length, 1);
  const exitCalls = pick('MiniGame_ExitMiniGame'); assert.equal(exitCalls.length, 1); assert.equal(exitCalls[0].args[0], 1);
  assert.equal(exitCalls[0].driver_call_index, n.wall_steps.at(-1).call_start + 2);
  assert.deepEqual(pick('MiniGame_KeyPressed').map(c => [c.driver_call_index, c.args[0]]),
    n.wall_steps.map((r, i) => [r.call_start, job.keys[i] >>> 0]));
  assert.deepEqual(pick('MiniGame_KeyReleased').map(c => c.driver_call_index), releaseWatches.slice(0, -1));
  for (const r of n.wall_steps) assert.equal(pick('MiniGame_KeyProc').filter(c => c.driver_call_index === r.call_start + 2).length, 1);
  assert.equal(Object.values(n.host_trace.by_name).reduce((a, b) => a + b, 0), n.host_trace.total);
  assert.ok(n.host_trace.total <= n.host_trace.budget); assert.match(n.host_trace.ordered_sha256, /^[0-9a-f]{64}$/);
  return { native_suffix_calls: ci - b.counts.calls, native_suffix_frames: frame - b.state.state.frame,
    native_mini_keys: job.keys.length, exit_call: exitCalls[0], mini_set_pop_calls: pick('MiniGame_SetPop').map(c => c.args[0] | 0) };
}

export function replayWebWall(m, corpus, job, route, onSession = null) {
  assert.ok(onSession === null || typeof onSession === 'function');
  assert.equal(route.length, 102); assert.deepEqual(route[101].action, { use: 29, inspect: 2 });
  assert.deepEqual(job.entry, WALL_ENTRY); assert.deepEqual(job.keys, wallKeys());
  let s; const prefix = replayWebStory(m, corpus, job.prefix, route.slice(0, 101), value => { s = value; });
  const prefixSeal = sha(JSON.stringify(prefix)), instructions = [], maps = [], phases = [], trace = [];
  let phase = '102';
  const execute = s.execute.bind(s), enter = s.enterMap.bind(s);
  s.execute = (f, i) => { instructions.push({ phase, site: { map: s.mapId, chunk: f.id, offset: i.offset, opcode: i.opcode, operands: [...i.operands] } }); return execute(f, i); };
  s.enterMap = id => { maps.push(id); return enter(id); };
  let menu;
  const inspect = s.inspect.bind(s);
  s.inspect = (...args) => { menu = { banks: projectStoryBanks(s), cursor_type: s.game.cursorType, selected_cursor: s.game.useCursorIdx }; return inspect(...args); };
  const action = applyStoryAction(m, s, { ...route[101], world: { x: 149, y: 54 } });
  s.inspect = inspect; drainStory(s, [], trace, true);
  assert.deepEqual(s.pendingRequest, { type: 'minigame', id: 0 }); assert.equal(s.wait, 'minigame');
  phases.push({ id: phase, map: s.mapId, banks: projectLiveStoryBanks(s), hit: action.hit, instruction_start: 0, instruction_end: instructions.length });
  const mini = new m.mini.MiniGameSession({ id: 0 }), steps = [];
  const projection = () => { const v = mini.snapshot(); return v.result ? { alive: false }
    : { alive: true, id: v.id, popup: v.popup, selected: v.selected, counters: v.counters }; };
  const entry = projection(); phase = '103'; const start = instructions.length;
  const mapping = { '-16': 'Escape', 50: 'ArrowUp', 52: 'ArrowLeft', 53: 'Enter', 54: 'ArrowRight', 56: 'ArrowDown' };
  let result = null;
  for (const key of job.keys) {
    const before = projection(), a = m.mini.wallKeyAction({ key: mapping[key] }); assert.ok(a);
    if (a.kind === 'confirm') mini.dispatch({ type: 'confirm' });
    // Active wall Escape is consumed as a no-op by the view, not a session action.
    else if (a.kind === 'cancel') assert.equal(mini.popup, -1);
    else { assert.equal(a.kind, 'move'); mini.dispatch({ type: 'select', index: m.mini.wallMove(mini.selected, a.direction) }); }
    const after = projection(); steps.push({ key, before, after });
    const r = mini.takeResult(); if (r) { assert.equal(result, null); result = r; s.resolveMinigame(r); }
  }
  assert.equal(result?.outcome, 'success'); assert.equal(mini.takeResult(), null);
  drainStory(s, [], trace, true); assert.ok(m.actions.isRoomIdle(s.snapshot()));
  phases.push({ id: phase, map: s.mapId, banks: projectStoryBanks(s), instruction_start: start, instruction_end: instructions.length });
  assert.equal(sha(JSON.stringify(prefix)), prefixSeal);
  s.execute = execute; s.enterMap = enter; s.inspect = inspect;
  if (onSession !== null) onSession(s);
  return { prefix, instructions, maps, phases, menu, entry, steps, result, trace };
}

export function compareWallStory(m, corpus, n, web, job) {
  const prefix = compareNativeStory(m, corpus, wallPrefixView(n), web.prefix, job.prefix);
  const suffix = validateWallSuffix(n, job), mapped = mapNativeStoryInstructions(m, corpus, n);
  const differences = [], equal = (field, a, b) => { if (!same(a, b)) differences.push({ field, native: a, web: b }); };
  equal('mini-entry', nativeWallProjection(n.wall_entry), web.entry);
  const steps = n.wall_steps.map((r, i) => {
    const before = nativeWallProjection(r.before), after = nativeWallProjection(r.after), w = web.steps[i];
    equal(`key-${i}-before`, before, w.before); equal(`key-${i}-after`, after, w.after);
    return { index: i, key: r.key, before, after, key_codes: r.key_codes, equal: same(before, w.before) && same(after, w.after) };
  });
  const rows = n.phases.slice(n.prefix_boundary.counts.phases).map((p, i) => {
    const w = web.phases[i], actual = mapped.slice(p.instruction_start, p.instruction_end).map(r => r.site),
      expected = web.instructions.slice(w.instruction_start, w.instruction_end).map(r => r.site), bankDifferences = [];
    equal(`${p.id}-map`, p.snapshot.state.map, w.map); equal(`${p.id}-instructions`, actual, expected);
    for (const [key, value] of Object.entries(w.banks)) {
      const raw = p.snapshot.banks[key], native = key === '_switchMap' ? raw.slice(0, 16) : raw;
      if (native !== value) bankDifferences.push({ field: key, native, web: value });
    }
    assert.match(p.snapshot.banks._switchMap.slice(16), /^0{104}$/);
    return { id: p.id, map: w.map, native_instructions: actual.length, web_instructions: expected.length,
      instruction_sequence_equal: same(actual, expected), banks_compared: 12, bank_differences: bankDifferences };
  });
  const entry = n.phases.at(-2); equal('selected-event', entry.selected_event, web.phases[0].hit.eventId); equal('can-move-edge', entry.can_move_edge, 0);
  const loads = n.observed_calls.slice(n.prefix_boundary.counts.observed_calls).filter(c => c.name === 'onMsgLoadMap').map(c => c.args[0]);
  equal('suffix-map-loads', loads, web.maps);
  const lastMenu = n.key_steps.at(-1).after, menuDifferences = [];
  for (const [key, value] of Object.entries(web.menu.banks)) {
    const native = key === '_switchMap' ? lastMenu.banks[key].slice(0, 16) : lastMenu.banks[key];
    if (native !== value) menuDifferences.push({ field: key, native, web: value });
  }
  for (const [key, native] of [['cursor_type', lastMenu.cursor_type], ['selected_cursor', Buffer.from(lastMenu.menu._iSelCursorIdx, 'hex').readInt32LE()]])
    if (native !== web.menu[key]) menuDifferences.push({ field: key, native, web: web.menu[key] });
  return { prefix, suffix, steps, rows, differences, menu_differences: menuDifferences,
    native_suffix_map_loads: loads, web_suffix_map_loads: web.maps,
    unique_native_sites: new Set(mapped.map(r => JSON.stringify(r.site))).size,
    suffix_mapped: mapped.slice(n.prefix_boundary.counts.instructions),
    bank_differences: rows.reduce((a, r) => a + r.bank_differences.length, 0),
    structural_equal: prefix.structural_equal && differences.length === 0 };
}

export function runNativeWall(root, job, output, onProgress = null) {
  assert.ok(!existsSync(output), 'Fresh wall evidence path required');
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  return new Promise((done, reject) => {
    const child = spawn(python, [resolve(HERE, 'rop1_native_wall_story_cpu.py'), '--root', root, '--output', output],
      { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let stderr = '', stdout = '';
    child.stdout.on('data', x => { stdout += x; const lines = stdout.split(/\r?\n/); stdout = lines.pop();
      for (const line of lines) { let event; try { event = JSON.parse(line); } catch { continue; } if (onProgress) onProgress(event); } });
    child.stderr.on('data', x => { stderr += x; }); child.on('error', reject); child.stdin.on('error', reject);
    child.on('close', code => {
      if (!existsSync(output)) return reject(new Error(`Wall CPU did not save evidence (${code}): ${stderr}`));
      const n = JSON.parse(readFileSync(output)); if (code || n.status !== 'WALL_STORY_BOUNDARY_REACHED') return reject(new Error(`Wall CPU incomplete: ${n.error}; ${stderr}`));
      done(n);
    }); child.stdin.end(JSON.stringify(job));
  });
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
async function main() {
  let root = process.cwd(), output; const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output'].includes(k) && !flags.has(k) && args[i + 1]); flags.add(k);
    if (k === '--root') root = resolve(args[++i]); else output = resolve(args[++i]); }
  assert.ok(output && !existsSync(output));
  const start = performance.now(), before = fingerprint(root), files = objectRunnerFiles(), planPath = resolve(root, 'tests/headless/first-chapter-data.mjs'), planBytes = readFileSync(planPath);
  const { FIRST_CHAPTER_ROUTE } = await import(pathToFileURL(planPath).href), route = plain(FIRST_CHAPTER_ROUTE);
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), contract = nativeWallContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const actions = chapterApproachActions(route.slice(0, 101), m.originalContext);
  const jobs = [1, 4].map(confirm_every => ({ job: { prefix: { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every, host_call_limit: 80000000, actions }, entry: plain(WALL_ENTRY), keys: wallKeys() }, path: `${output}.native-${confirm_every}.json`, error: null }));
  for (const j of jobs) { assert.ok(!existsSync(j.path)); j.web = replayWebWall(m, corpus, j.job, route); }
  await Promise.all(jobs.map(async j => { try {
    const n = await runNativeWall(root, j.job, j.path, progress => console.log(JSON.stringify({ cadence: j.job.prefix.confirm_every, ...progress })));
    j.sha256 = sha(readFileSync(j.path)); j.runtime = n.runtime_before; j.comparison = compareWallStory(m, corpus, n, j.web, j.job);
  } catch (e) { j.error = e.stack; }
  console.log(JSON.stringify({ cadence: j.job.prefix.confirm_every, error: j.error, structural_equal: j.comparison?.structural_equal })); }));
  const after = fingerprint(root), filesAfter = objectRunnerFiles();
  const sealed = before.fingerprint === after.fingerprint && same(files, filesAfter) && sha(planBytes) === sha(readFileSync(planPath));
  const compared = jobs.every(j => j.comparison && !j.error), cadenceEqual = compared && same(jobs[0].comparison.steps, jobs[1].comparison.steps)
    && same(jobs[0].comparison.rows, jobs[1].comparison.rows) && same(jobs[0].comparison.differences, jobs[1].comparison.differences);
  const summary = { compared_jobs: jobs.filter(j => j.comparison).length, parallelism: 2,
    native_mini_keys: jobs.reduce((a, j) => a + (j.comparison?.suffix.native_mini_keys ?? 0), 0),
    native_suffix_calls: jobs.reduce((a, j) => a + (j.comparison?.suffix.native_suffix_calls ?? 0), 0),
    native_suffix_frames: jobs.reduce((a, j) => a + (j.comparison?.suffix.native_suffix_frames ?? 0), 0),
    suffix_differences: jobs.reduce((a, j) => a + (j.comparison?.differences.length ?? 0) + (j.comparison?.bank_differences ?? 0) + (j.comparison?.menu_differences.length ?? 0), 0) };
  const status = !sealed || !compared ? 'INCOMPLETE' : !cadenceEqual || summary.suffix_differences || jobs.some(j => !j.comparison.structural_equal || j.comparison.prefix.bank_differences || j.comparison.prefix.menu_differences)
    ? 'DECLARED_STORY_DIFFERENCES_FOUND' : 'DECLARED_WALL_STORY_PROJECTION_MATCHED';
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-owner-earned-first-wall-game', status, full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, runner_files_before: files, runner_files_after: filesAfter, sealed,
    plan_sha256: sha(planBytes), route, contract, jobs, summary, cadence_equal: cadenceEqual, duration_ms: Math.round(performance.now() - start),
    limits: ['Explicit original bootstrap/map105 and integer cursor APIs, not title/Android/OS startup/input parity',
      'Both lanes earn101 inputs and then use owned hammer through real menus; no saved guest, script, queue, bank or result injection',
      'Wall keys exercise instructions, up/left clamps, active CLR, six15-hit regions, one capped extra hit and success confirmation',
      'Original keys50/56 map semantically to web ArrowUp/ArrowDown; browser numpad2/8 follows a separate user-requested convention',
      'Web uses actual session and input helpers, not mounted DOM/controller/app render/audio or identical frame pacing',
      'Only declared wall path and room continuation; all other mini branches, arbitrary timings, final pixels and decoded sound remain separate scope'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status, sealed, summary, cadence_equal: cadenceEqual, duration_ms: result.duration_ms }));
  process.exitCode = status === 'INCOMPLETE' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
