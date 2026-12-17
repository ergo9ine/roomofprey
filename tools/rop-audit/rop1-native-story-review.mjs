#!/usr/bin/env node
// Original process/render owners earn their own state. Only explicit loader,
// world-coordinate and reviewed menu/dialogue-key inputs cross the native boundary.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus, instructionProvenanceSites } from './rop1-vm-boundaries-fast-audit.mjs';
import { applyStoryAction, drainStory } from './rop1-story-route-review.mjs';
import { projectCheckpoint } from './rop1-save-profile-review.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
import { sha } from './rop1-cpu-render-harness.mjs';
import { dispatchStoryContact, storyContactAt } from './rop1-story-cursor.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const STORY_BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
  'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch', 'createItem'];
export const STORY_BANKS = { _switchChar: 7, _switchKeyword: 21, _switchQuest: 14, _switchEvent: 27,
  _switchMap: 60, _switchUnder: 3, _switchNPC: 143, _switchEnd: 3, _useData: 3, _bag: 15, _cntClear: 1, _idxEdgeMap: 4 };
export const STORY_MENU_BANKS = { _itemMenu: 28, _itemMenuState: 1, _itemPopup: 44,
  _itemPopupEnable: 4, _charMenu: 28, _iSelCursorIdx: 4 };
const ORIGINAL = { apk_sha256: 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a',
  guest_sha256: 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930',
  vfs_sha256: '5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b' };
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hex = a => Buffer.from(a).toString('hex');

export function nativeStoryContract(bytes) {
  const n = readReviewedNative(bytes), word = a => n.read(a, 4).readUInt32LE();
  for (const [a, w] of [[0x5b554, 0xe3530000],
    [0x5b5f0, 0xe3e02000], [0x5b5f8, 0xe984000c], [0x5b628, 0xe3a03000],
    [0x5b62c, 0xe8840029], [0x30124, 0xe5d30044], [0x3012c, 0x13a00001], [0x5c0a4, 0xe280000c]]) {
    assert.equal(word(a), w, `Native contract @${a.toString(16)}`);
  }
  const branch = (a, to) => { const w = word(a); assert.equal((w >>> 25) & 7, 5);
    assert.equal((a + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, to); };
  branch(0x5b55c, 0x5b580); assert.equal(word(0x5b55c) >>> 28, 13); // signed LE
  branch(0x39064, 0x388a0); branch(0x4d774, 0x3bbd8); branch(0x4d778, 0x4a204);
  return { guest_sha256: n.sha256, reviewed: [[0x5b53c, 256], [0x39024, 144], [0x30110, 44],
    [0x4d6d4, 456], [0x3b538, 124], [0x3c298, 72], [0x5c084, 36]].map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })) };
}

export function nativeStoryMenuContract(bytes) {
  const n = readReviewedNative(bytes), word = a => n.read(a, 4).readUInt32LE();
  for (const [a, to] of [[0x3d924, 0x3b2b8], [0x4b894, 0x4b784], [0x4b87c, 0x51910],
    [0x4b864, 0x515b8], [0x3c26c, 0x3c1d0], [0x3c28c, 0x3b630]]) {
    const w = word(a); assert.equal((w >>> 25) & 7, 5);
    assert.equal((a + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, to);
  }
  return { guest_sha256: n.sha256, reviewed: [[0x3d784, 752], [0x3b0a8, 112], [0x3b144, 196],
    [0x4b188, 160], [0x4b228, 188], [0x4b750, 332], [0x2fb80, 148], [0x515b8, 56],
    [0x3c1d0, 196]].map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })) };
}

export function nativeStoryMergeContract(bytes) {
  const n = readReviewedNative(bytes);
  for (const [address, target] of [[0x4b7b8, 0x4b7e8], [0x4b7e8, 0x4b44c],
    [0x4b660, 0x4b4b0], [0x4b580, 0x4a22c], [0x4b594, 0x4a22c],
    [0x4b5ac, 0x4a3b8], [0x4b5c4, 0x4ac6c], [0x3afcc, 0x3af28]]) {
    const w = n.read(address, 4).readUInt32LE(); assert.equal((w >>> 25) & 7, 5);
    assert.equal((address + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
  }
  return { guest_sha256: n.sha256, reviewed: [[0x4b44c, 84], [0x4b4b0, 460],
    [0x4b784, 168], [0x4a22c, 140], [0x4a3b8, 68], [0x51734, 84],
    [0x3afbc, 36]].map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })) };
}

export function nativeStoryChapterContract(bytes) {
  const n = readReviewedNative(bytes);
  for (const [address, target] of [[0x2fab4, 0x3b6b4], [0x2fbb4, 0x515f0],
    [0x2fbf0, 0x4a928], [0x2fbfc, 0x3b5d8], [0x4b814, 0x2fa80],
    [0x4b6b0, 0x4a22c], [0x4b6e0, 0x4a3b8], [0x309d8, 0x3949c],
    [0x309e8, 0x30110], [0x30a64, 0x309b8], [0x394d0, 0x3943c]]) {
    const w = n.read(address, 4).readUInt32LE(); assert.equal((w >>> 25) & 7, 5);
    assert.equal((address + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
  }
  return { guest_sha256: n.sha256, reviewed: [[0x2fa80, 108], [0x2fb80, 148],
    [0x3b6b4, 208], [0x51508, 288], [0x4b808, 24], [0x4b67c, 212], [0x4ac6c, 172],
    [0x3089c, 284], [0x309b8, 44], [0x309e4, 180], [0x3949c, 76]]
    .map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })) };
}

export function nativeStoryIdle(s) {
  const q = s.queue;
  const empty = same(q, [0, 0xffffffff, 0, 0]) || (q[0] !== 0 && q[1] === 0);
  return s.process === 'GameFrame_Process' && s.render === 'GameFrame_Render' && s.key === 'GameFrame_KeyPressed'
    && same(s.token, [0, 0, 0]) && empty;
}
function validateBanks(banks, schema = STORY_BANKS) {
  assert.deepEqual(Object.keys(banks).sort(), Object.keys(schema).sort());
  for (const [name, size] of Object.entries(schema)) assert.match(banks[name], new RegExp(`^[0-9a-f]{${size * 2}}$`), name);
}
export function validateStoryTrace(n, job) {
  assert.equal(n.schema_version, 1); assert.equal(n.kind, 'original-arm-stateful-story-owner-loop');
  assert.equal(n.status, 'STORY_BOUNDARIES_REACHED'); assert.equal(n.error, null); assert.deepEqual(n.job, job);
  for (const [key, value] of Object.entries(ORIGINAL)) assert.equal(n[key], value);
  assert.deepEqual(n.runtime_before, n.runtime_after); assert.equal(n.runtime_before.unicorn, '2.1.4');
  assert.equal(n.runtime_before.pyelftools, '0.33'); assert.ok(Object.keys(n.runtime_before.files).length >= 75);
  assert.equal(Object.values(n.host_trace.by_name).reduce((a, b) => a + b, 0), n.host_trace.total);
  assert.match(n.host_trace.ordered_sha256, /^[0-9a-f]{64}$/);
  const hostLimit = job.host_call_limit ?? 10000000;
  assert.ok(Number.isInteger(hostLimit) && hostLimit >= 1 && hostLimit <= 100000000);
  assert.ok(n.host_trace.total <= hostLimit, 'Host call budget exhaustion cannot pass');
  if (n.story_observer_version !== undefined) {
    assert.equal(n.story_observer_version, 2); assert.equal(n.observer_call_binding, 1);
    assert.equal(n.host_trace.budget, hostLimit);
  }
  assert.deepEqual(n.boot_banks.map(b => b.after), ['cold-guest', ...STORY_BOOT]);
  for (const b of n.boot_banks) validateBanks(b.banks);
  const ids = ['opening', ...job.actions.map(a => String(a.id))];
  assert.deepEqual(n.phases.map(p => p.id), ids); assert.equal(new Set(ids).size, ids.length);
  let ci = 0, oi = 0, fi = 0, ii = 0, ki = 0, instruction = 0, frame = 0, clock = 100000;
  let phaseId = 'boot'; const callContexts = [];
  const call = (name, args = []) => {
    callContexts.push({ phase: phaseId, frame, clock_ms: clock });
    const c = n.calls[ci++], o = n.observations[oi++]; assert.ok(c && o, `Missing native call ${name}`);
    assert.equal(c.name, name); assert.deepEqual(c.args, args); assert.equal(c.at_ms, clock);
    assert.equal(c.instruction_limit, 0); assert.equal(c.timeout_ms, 30000);
    assert.equal(c.pc, 0x200ff000); assert.deepEqual(o, { call: name, r0: c.args_at_return[0] });
    return o.r0;
  };
  for (const name of STORY_BOOT) call(name);
  phaseId = 'opening';
  call('onMsgLoadMap', [job.start_map]); call('onMsgMapLoaded');
  for (const [pi, phase] of n.phases.entries()) {
    phaseId = phase.id;
    const phaseStartFrame = frame;
    assert.ok(Number.isInteger(phase.frames) && phase.frames >= 0 && phase.frames <= job.max_frames);
    assert.equal(phase.instruction_start, instruction); assert.ok(phase.instruction_end >= instruction);
    if (pi) {
      const action = job.actions[pi - 1];
      if (Object.hasOwn(action, 'keys')) {
        assert.ok(Array.isArray(action.keys) && action.keys.length > 0 && action.keys.length <= 100);
        let previous = null;
        const checkMenu = snapshot => {
          assert.equal(snapshot.state.phase, phase.id); assert.equal(snapshot.state.frame, frame);
          assert.equal(snapshot.state.clock_ms, clock); assert.equal(snapshot.state.skip, 0);
          validateBanks(snapshot.banks); validateBanks(snapshot.menu, STORY_MENU_BANKS);
          if (n.story_observer_version === 2) {
            if (snapshot.state.key === 'CharSelMenu_KeyPressed') {
              assert.match(snapshot.character_rows, /^[0-9a-f]{50}$/);
              const data = Buffer.from(snapshot.menu._charMenu, 'hex'), count = data[0], selected = data[3];
              assert.ok(count > 0 && count <= 25 && selected < count);
              const rows = [...Buffer.from(snapshot.character_rows, 'hex').subarray(0, count)];
              assert.ok(rows.every((r, i) => r < 25 && (!i || r > rows[i - 1])));
            } else assert.equal(Object.hasOwn(snapshot, 'character_rows'), false);
          }
          assert.equal(call('Cursor_getCursorType'), snapshot.cursor_type);
        };
        for (const key of action.keys) {
          assert.ok([-16, 50, 52, 53, 54, 56].includes(key));
          const step = (n.key_steps ?? [])[ki++]; assert.ok(step, 'Missing native menu key step');
          assert.equal(step.phase, phase.id); assert.equal(step.key, key); checkMenu(step.before);
          if (previous) assert.deepEqual(step.before, previous);
          else {
            assert.deepEqual(step.before.banks, n.phases[pi - 1].snapshot.banks);
            assert.deepEqual(step.before.state, { ...n.phases[pi - 1].snapshot.state, phase: phase.id });
          }
          assert.ok(['GameFrame_KeyPressed', 'GMenuFrame_KeyPressed', 'ItemMenu_KeyPressed', 'CharSelMenu_KeyPressed'].includes(step.before.state.key));
          assert.deepEqual(n.inputs[ii++], { phase: phase.id, frame, kind: 'menu-key', key });
          call('MainFrame_KeyPressed', [key]);
          clock += job.step_ms; assert.deepEqual(n.observations[oi++], { clock_ms: clock });
          call('MainFrame_Process'); call('MainFrame_Render'); call('MainFrame_KeyReleased', [key]); frame++;
          checkMenu(step.after); previous = step.after;
        }
        assert.ok(nativeStoryIdle(previous.state), 'Menu key plan did not return to room');
        if (!Object.hasOwn(action, 'world')) assert.deepEqual(phase.snapshot, { state: previous.state, banks: previous.banks });
      }
      if (Object.hasOwn(action, 'world')) {
      assert.deepEqual(n.inputs[ii++], { phase: phase.id, frame, kind: 'inspect-world', world: action.world });
      call('Cursor_moveDirectX', [action.world[0]]); call('Cursor_moveDirectY', [action.world[1]]);
      const actual = [call('getCursorX'), call('getCursorY')]; assert.deepEqual(actual, action.world); assert.deepEqual(phase.actual_world, actual);
      call('Cursor_CheckMapEdge'); call('Cursor_CheckObject'); assert.equal(call('Cursor_getCurEvtNum'), phase.selected_event);
      assert.equal(call('Cursor_GetCurCanMoveEdge'), phase.can_move_edge); assert.ok([0, 1].includes(phase.can_move_edge));
      call('Cursor_doingOkKey');
      } else {
        assert.ok(Object.hasOwn(action, 'keys'));
        for (const key of ['selected_event', 'can_move_edge', 'actual_world']) assert.equal(Object.hasOwn(phase, key), false);
      }
    }
    for (let tick = 0; tick <= phase.frames; tick++) {
      const s = n.frames[fi++]; assert.ok(s); assert.equal(s.phase, phase.id); assert.equal(s.frame, frame);
      assert.equal(s.clock_ms, clock); assert.equal(s.skip, 0);
      if (tick === phase.frames) { assert.ok(nativeStoryIdle(s)); assert.deepEqual(phase.snapshot.state, s); break; }
      assert.ok(!nativeStoryIdle(s));
      if (s.key === 'EventMgr_KeyPressed') {
        assert.equal(call('EventMgr_isSelectPopup'), 0, 'Unplanned native choice');
        if (tick % job.confirm_every === 0) {
          const talk = call('EventMgr_isTalkState'), popup = call('EventMgr_isNtPopup');
          assert.ok([0, 1].includes(talk) && [0, 1].includes(popup));
          if (talk || popup) {
            assert.deepEqual(n.inputs[ii++], { phase: phase.id, frame, kind: 'confirm-dialogue-or-popup', talk, popup });
            call('MainFrame_KeyPressed', [53]); call('MainFrame_KeyReleased', [53]);
          }
        }
      }
      assert.ok(!['MiniGame_KeyPressed', 'GameOver_KeyPressed'].includes(s.key));
      clock += job.step_ms; assert.deepEqual(n.observations[oi++], { clock_ms: clock });
      call('MainFrame_Process'); call('MainFrame_Render'); frame++;
    }
    validateBanks(phase.snapshot.banks);
    for (const r of n.instructions.slice(instruction, phase.instruction_end)) {
      assert.equal(r.phase, phase.id); assert.ok(Number.isInteger(r.frame) && r.frame >= phaseStartFrame && r.frame <= frame);
    }
    instruction = phase.instruction_end;
  }
  assert.equal(instruction, n.instructions.length); assert.equal(ci, n.calls.length); assert.equal(oi, n.observations.length);
  assert.equal(fi, n.frames.length); assert.equal(ii, n.inputs.length);
  assert.equal(ki, (n.key_steps ?? []).length);
  const watches = ['onMsgLoadMap', 'onMsgMapLoaded', 'EventMgr_checkAndDoEvent', 'EventMgr_OnEventMsgOkKey', 'EventMgr_setTextScript', 'GameFrame_SetElementFunc',
    'GMenuFrame_OnMsgGameMenu', 'ItemMenu_OnMsgOpen', 'ItemPopupList_select', 'GameData_initUseData', 'ItemPopupList_setUseItem',
    'ItemPopupList_setUseItemMode', 'CharSelMenu_OnMsgOpen', 'GameData_setUseChar',
    'processItemMerge', 'processItemDisAsm', 'Item_removeItem', 'Item_insertItem',
    'EventMgr_onMsgMoveEdge', 'getCountEnableChar', 'CharListInfo_getProfile',
    'ItemMenu_setNotifyItem', 'ItemMenu_checkGetItemList'];
  assert.ok(n.observed_calls.every(c => watches.includes(c.name)));
  if (n.observer_call_binding !== undefined) {
    assert.equal(n.observer_call_binding, 1); let previous = -1;
    for (const c of n.observed_calls) {
      assert.ok(Number.isInteger(c.driver_call_index) && c.driver_call_index >= previous && c.driver_call_index < ci);
      previous = c.driver_call_index;
      const context = callContexts[c.driver_call_index];
      assert.deepEqual({ phase: c.phase, frame: c.frame, clock_ms: c.clock_ms }, context);
    }
  }
  const dispatched = n.observed_calls.filter(c => c.name === 'EventMgr_OnEventMsgOkKey').map(c => c.args[0]);
  assert.deepEqual(dispatched, n.phases.slice(1).filter(p => Object.hasOwn(p, 'selected_event')
    && p.can_move_edge === 0 && (p.selected_event | 0) >= 0).map(p => p.selected_event));
  if (n.story_observer_version === 2) {
    const edgeCalls = n.observed_calls.filter(c => c.name === 'EventMgr_onMsgMoveEdge');
    assert.deepEqual(edgeCalls.map(c => c.phase), n.phases.slice(1).filter(p => p.can_move_edge === 1).map(p => p.id));
    for (const c of edgeCalls) {
      assert.ok([1, 2, 3, 4].includes(c.args[0]));
      assert.equal(n.calls[c.driver_call_index].name, 'Cursor_doingOkKey');
    }
  }
  return { calls: ci, frames: frame, confirmations: n.inputs.filter(i => i.kind === 'confirm-dialogue-or-popup').length };
}

export function mapNativeStoryInstructions(m, corpus, n) {
  const indexes = new Map(), buffers = new Set();
  for (const map of m.mapsJson.maps) {
    const raw = Buffer.concat(map.functions.chunks.map(c => Buffer.from(c.hex, 'hex'))), sites = new Map();
    let position = 0;
    for (const c of map.functions.chunks) { assert.equal(c.position, position); position += c.length; assert.equal(c.length, c.hex.length / 2);
      for (const site of corpus.sites.filter(s => s.map === map.id && s.chunk === c.id)) sites.set(c.position + site.offset, { site, end: position }); }
    indexes.set(map.id, { raw, sites });
  }
  const rows = n.instructions.map(r => {
    const map = indexes.get(r.map); assert.ok(map, 'Native map must belong to the original corpus');
    // _script+12 is a mutable Token; its +8 member is the currently selected
    // end, not allocation length. The CPU records a bounded original prefix.
    const prefix = n.script_buffers[r.buffer_sha256]; assert.ok(prefix);
    assert.ok(Number.isInteger(prefix.size) && prefix.size >= r.end && prefix.size <= map.raw.length);
    const bytes = map.raw.subarray(0, prefix.size); assert.equal(r.buffer_sha256, sha(bytes)); buffers.add(r.buffer_sha256);
    assert.deepEqual(prefix, { size: bytes.length, hex: bytes.toString('hex') });
    const item = map.sites.get(r.offset); assert.ok(item, 'Native offset must be an actual opcode boundary');
    assert.equal(r.opcode, item.site.opcode); assert.equal(r.end, item.end); assert.equal(r.return_to, 0x39068);
    return { phase: r.phase, frame: r.frame, site: item.site };
  });
  assert.deepEqual(Object.keys(n.script_buffers).sort(), [...buffers].sort()); return rows;
}
export function projectStoryBanks(s) {
  const b = projectCheckpoint(s.exportCheckpoint()); delete b._mapToLoad;
  // Only the first eight native minimap bytes are the web's logical bank.
  // Keep the other 52 bytes as a separately labelled zero-tail control below.
  return { ...b, _switchEnd: hex(s.exportProfile().endings), _useData: hex(s.game.useData), _idxEdgeMap: hex(s.game.edgeMap) };
}
// Reviewed normalized semantic prefix pins ({n,mapId,action,world,inv} JSON),
// independently derived from the audited 101-step input file. The full
// chapter pin below covers the same payload shape for all 101 steps.
const semanticInputSha = prefix => sha(JSON.stringify(prefix.map(({ n, mapId, action, world, inv }) =>
  ({ n, mapId, action, world, inv }))));
export const OPENING_INPUT_SHA256 = '02e6703e9dc7d32575d8d04db13776ac9286bf24e74971efe00d3fccdf52fd1f';
export const FIRST_ROOM_INPUT_SHA256 = '5d6e87093cf0a8b046fcd5085e348d5960a7b5e3b88ef285f08f5e9b769f99f6';
export const EARLY_ROOMS_INPUT_SHA256 = 'eb4e8de2fb6e40eacfcdb7a271a32c77dbecc0e4f1e8c346f3fe960baf7e9a67';
export function openingActions(prefix) {
  assert.equal(prefix.length, 2, 'Only the personally reviewed opening input plan is supported');
  assert.deepEqual(prefix.map(p => [p.n, p.mapId, p.action]), [
    [1, 0, { inspect: 2 }], [2, 0, { inspect: 13 }],
  ], 'Only the personally reviewed opening input plan is supported');
  assert.equal(semanticInputSha(prefix), OPENING_INPUT_SHA256, 'Unreviewed opening input plan');
  return prefix.map(p => ({ id: String(p.n),
    ...(p.world ? { world: [Math.floor(p.world.x), Math.floor(p.world.y)] } : {}),
  }));
}
export function firstRoomActions(prefix) {
  assert.deepEqual(prefix.map(p => [p.n, p.mapId, p.action]), [
    [1, 0, { inspect: 2 }], [2, 0, { inspect: 13 }], [3, 0, { inspect: 13, use: 13 }],
    [4, 0, { inspect: 2, use: 0 }], [5, 0, { transfer: { item: 0, row: 0 } }],
    [6, 0, { inspect: 2, use: 0, transferred: true }], [7, 0, { inspect: 2 }],
  ], 'Only the personally reviewed first-room input plan is supported');
  assert.equal(semanticInputSha(prefix), FIRST_ROOM_INPUT_SHA256, 'Unreviewed first-room input plan');
  return prefix.map(p => ({ id: String(p.n),
    ...([3, 4].includes(p.n) ? { keys: [-16, 53, 53, 53] } : {}),
    ...(p.n === 5 ? { keys: [-16, 53, 53, 56, 54, 53, 53] } : {}),
    ...(p.world ? { world: [Math.floor(p.world.x), Math.floor(p.world.y)] } : {}),
  }));
}

export function earlyRoomsActions(prefix) {
  assert.equal(prefix.length, 20, 'Only the personally reviewed twenty-action early-room plan is supported');
  const first = firstRoomActions(prefix.slice(0, 7));
  assert.deepEqual(prefix.slice(7).map(p => [p.n, p.mapId, p.action]), [
    [8, 1, { inspect: 6 }], [9, 1, { inspect: 17 }], [10, 1, { inspect: 13 }],
    [11, 1, { combine: [1, 2] }], [12, 1, { combine: [3, 5] }],
    [13, 1, { transfer: { item: 6, row: 0 } }], [14, 1, { inspect: 9, use: 6, transferred: true }],
    [15, 1, { inspect: 3, use: 7 }], [16, 1, { inspect: 3 }],
    [17, 2, { inspect: 4 }], [18, 2, { inspect: 7 }], [19, 2, { inspect: 3, use: 8 }],
    [20, 2, { inspect: 3 }],
  ], 'Unreviewed early-room semantic plan');
  assert.equal(semanticInputSha(prefix), EARLY_ROOMS_INPUT_SHA256, 'Unreviewed early-room input plan');
  // Inputs only: actual native menus choose the two owned slots and perform
  // the merge. The notification and two back keys return through real owners.
  const keys = {
    11: [-16, 53, 53, 54, 53, 54, 53, 53, -16, -16],
    12: [-16, 53, 54, 53, 54, 53, 53, 53, -16, -16],
    13: [-16, 53, 53, 56, 54, 53, 53],
    15: [-16, 53, 53, 53], 19: [-16, 53, 53, 53],
  };
  assert.deepEqual([Math.floor(prefix[16].world.x), Math.floor(prefix[16].world.y)], [170, 142]);
  // Map2 is174px wide. The original positive-X movement clamps at width-10,
  // so use the reviewed164,142 point inside the same event4 hotspot in BOTH
  // lanes. Preserve the original route data and never normalize CPU readback.
  return [...first, ...prefix.slice(7).map(p => ({ id: String(p.n),
    ...(keys[p.n] ? { keys: [...keys[p.n]] } : {}),
    ...(p.world ? { world: p.n === 17 ? [164, 142] : [Math.floor(p.world.x), Math.floor(p.world.y)] } : {}),
  }))];
}

// Approved ROP1-B342 (S05-03): step 35 (map 4, item 16 transferred via row 20) world changed from (122.8,150.3) to (118.8,146.3) because the armed-item icon rect (14x13) now selects post-F31 sprite 6 (target 114,142,7,6) instead of zone 13. B342 also refined steps 44 (world 21.5,56.5) and 48 (world 46.5,140.5) in tests/headless/first-chapter-data.mjs, so this pin covers those refined inputs.
// QA-07 independent verification: the citing B342 commit is no longer reachable
// in this tree, so the pin was re-derived from the audited course evidence plus
// a fresh normalization of the two tracked data files. Their LF-normalized
// contents hash to a519ebff…/85b1b045… (the audited values), and the semantic
// payload below ({n,mapId,action,world,inv} JSON of the first 101 steps)
// hashes to d3f7b101…; the previous fbde1310… pin never matched that payload.
export const CHAPTER_INPUT_SHA256 = 'd3f7b10135ef051c5596f67d2f31d8980dc37b30519330dffd453665ec6dc03f';
export function chapterApproachActions(prefix, context) {
  assert.equal(prefix.length, 101, 'Reviewed route ends BEFORE the first minigame request');
  // Pin input semantics, not expected results. Declared bag order chooses key
  // positions only; no inventory, flag, event id or result crosses into ARM.
  assert.equal(semanticInputSha(prefix), CHAPTER_INPUT_SHA256, 'Unreviewed chapter input plan');
  const actions = earlyRoomsActions(prefix.slice(0, 20));
  const transferSteps = { 24: 1, 33: 5, 35: 5 };
  for (const p of prefix.slice(20)) {
    const a = p.action, out = { id: String(p.n) };
    const slotKeys = item => { const slot = p.inv.indexOf(item);
      assert.ok(slot >= 0 && slot <= 3, 'Unreviewed inventory-key position'); return Array(slot).fill(54); };
    if (a.combine) out.keys = [-16, 53, ...slotKeys(a.combine[0]), 53, 54, 53,
      ...slotKeys(a.combine[1]), 53, 53, -16, -16];
    // Two original result-item notices need TWO confirmations, then two backs.
    else if (a.disassemble !== undefined) out.keys = [-16, 53, ...slotKeys(a.disassemble), 53, 56, 53, 53, 53, -16, -16];
    else if (a.transfer || a.transferRow !== undefined) {
      assert.ok(Object.hasOwn(transferSteps, p.n));
      out.keys = [-16, 53, ...slotKeys(a.transfer?.item ?? a.use), 53, 56, 54, 53,
        ...Array(transferSteps[p.n]).fill(56), 53];
    } else if (a.use !== undefined && !a.transferred) out.keys = [-16, 53, ...slotKeys(a.use), 53, 53];
    if (a.edge !== undefined) {
      assert.equal(a.edge, 2); const map = context.mapsJson.maps.find(x => x.id === p.mapId);
      const d = context.imageDimensions[map.imageId];
      assert.deepEqual(d, { w: [3, 4].includes(p.mapId) ? 248 : p.mapId === 16 ? 206 : 176, h: 206 });
      out.world = [d.w >> 1, d.h - 10];
    } else if (p.world) out.world = [Math.floor(p.world.x), Math.floor(p.world.y)];
    assert.ok(out.keys || out.world); actions.push(out);
  }
  return actions;
}
export function replayWebStory(m, corpus, job, prefix = null, onSession = null) {
  assert.ok(onSession === null || typeof onSession === 'function');
  const chapter = prefix?.length === 101;
  if (prefix) assert.deepEqual(job.actions, chapter ? chapterApproachActions(prefix, m.originalContext)
    : prefix.length === 20 ? earlyRoomsActions(prefix)
    : prefix.length === 2 ? openingActions(prefix) : firstRoomActions(prefix));
  else {
    assert.ok(job.actions.every(a => !Object.hasOwn(a, 'keys')), 'Menu inputs need a reviewed semantic input plan');
    assert.equal(job.start_map, 0, 'A reviewed input prefix is required for start_map=105');
  }
  // Match the app's catalog-backed constructor dependency. Without it the VM
  // deliberately enters a degraded mode and cannot clear same-profile rows.
  // Supplying the real lookup functions is not supplying expected flag values.
  assert.ok(m.originalContext.characterData, 'App character catalog wiring is required');
  const s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 }), instructions = [], phases = [], maps = [], menu = [];
  const valid = instructionProvenanceSites(corpus.sites), execute = s.execute.bind(s), enter = s.enterMap.bind(s);
  let phase = 'opening';
  let captureMenu = false, transfer = null;
  const inspect = s.inspect.bind(s), menuSnapshot = () => ({ phase, banks: projectStoryBanks(s), cursor_type: s.game.cursorType,
    selected_cursor: s.game.useCursorIdx, ...(transfer ? { transfer } : {}) });
  s.inspect = (...args) => { if (captureMenu) { menu.push(menuSnapshot()); captureMenu = false; } return inspect(...args); };
  s.execute = (f, i) => { const site = { map: s.mapId, chunk: f.id, offset: i.offset, opcode: i.opcode, operands: [...i.operands] };
    assert.ok(valid.has(JSON.stringify(site))); instructions.push({ phase, site }); return execute(f, i); };
  s.enterMap = id => { maps.push(id); return enter(id); };
  const finish = (start, hit = null, edge = null) => { drainStory(s, [], [], true); assert.ok(m.actions.isRoomIdle(s.snapshot()), 'Unplanned web wait/choice');
    phases.push({ id: phase, instruction_start: start, instruction_end: instructions.length, map: s.mapId, banks: projectStoryBanks(s), hit,
      ...(edge === null ? {} : { edge }) }); };
  if (job.start_map === 105) s.startNewGame(); else { assert.equal(job.start_map, 0); s.enterMap(0); }
  finish(0);
  for (const [index, a] of job.actions.entries()) {
    phase = String(a.id); const start = instructions.length, world = a.world && { x: a.world[0], y: a.world[1] };
    let action;
    if (prefix) {
      const step = prefix[index]; transfer = null;
      if (chapter) {
        assert.deepEqual(s.game.itemSlots, step.inv, 'Owned bag order before menu/input');
        const row = step.action.transfer?.row ?? step.action.transferRow;
        if (row !== undefined) transfer = { row, profile: m.catalog.getCharacterProfile(m.catalogs, row),
          rows: Array.from({ length: 25 }, (_, i) => i).filter(i => m.state.getSwitchChar(s.game, i) === 1) };
      }
      captureMenu = !!a.keys && !!world;
      if (step.action.edge !== undefined) {
        assert.equal(s.mapId, step.mapId); assert.ok(m.actions.isRoomIdle(s.snapshot()));
        // Explicit cursor-coordinate API stimuli in BOTH lanes, not a mapped
        // OS key/pointer claim. Actual web movement and edge gate remain live.
        s.moveCursorImmediate(world.x, world.y, 'audit-coordinate-input');
        assert.deepEqual(s.game.cursor, world); assert.equal(m.actions.eligibleRoomEdge(s.snapshot()), 2);
        action = m.actions.tryRoomEdge(s, s.snapshot()); assert.equal(action.dispatched, true);
      } else action = applyStoryAction(m, s, { ...step, world });
      assert.equal(captureMenu, false, 'Menu-use boundary was not observed');
      if (a.keys && !world) menu.push(menuSnapshot());
    } else {
      // No reviewed plan: dispatch only the live Pack 1 contact at the job
      // coordinate (a miss records hit:null with no event, as in the guest).
      action = dispatchStoryContact(s, storyContactAt(s, world));
    }
    finish(start, action.hit ?? null, prefix?.[index].action.edge ?? null);
  }
  // A continuation receives the actual earned session, never a restored bank.
  // Remove prefix instrumentation first so later actions cannot rewrite its trace.
  s.execute = execute; s.enterMap = enter; s.inspect = inspect;
  if (onSession !== null) onSession(s);
  return { phases, instructions, maps, ...(prefix ? { menu } : {}) };
}

export function compareStoryTransfers(n, web) {
  const rows = [];
  for (const w of (web.menu ?? []).filter(x => x.transfer)) {
    const step = n.key_steps.filter(x => x.phase === w.phase).at(-1);
    assert.equal(step?.key, 53); assert.equal(step.before.state.key, 'CharSelMenu_KeyPressed');
    const menu = Buffer.from(step.before.menu._charMenu, 'hex'), raw = Buffer.from(step.before.character_rows, 'hex');
    assert.equal(raw.length, 25); const candidates = [...raw.subarray(0, menu[0])], selectedIndex = menu[3];
    assert.ok(menu[0] > 0 && menu[0] <= 25 && selectedIndex < candidates.length);
    const calls = n.observed_calls.filter(c => c.phase === w.phase && c.name === 'GameData_setUseChar');
    assert.equal(calls.length, 1); assert.equal(n.calls[calls[0].driver_call_index].name, 'MainFrame_KeyPressed');
    assert.deepEqual(n.calls[calls[0].driver_call_index].args, [53]);
    const actual = { rows: candidates, row: candidates[selectedIndex], profile: calls[0].args[0] }, differences = [];
    for (const field of ['rows', 'row', 'profile']) if (!same(actual[field], w.transfer[field]))
      differences.push({ field, native: actual[field], web: w.transfer[field] });
    rows.push({ phase: w.phase, fields_compared: 3, native: actual, web: w.transfer,
      native_selected_index: selectedIndex, differences });
  }
  return rows;
}
export function compareNativeStory(m, corpus, n, web, job) {
  const trace = validateStoryTrace(n, job), mapped = mapNativeStoryInstructions(m, corpus, n), rows = [];
  assert.deepEqual(n.phases.map(p => p.id), web.phases.map(p => p.id));
  for (const [i, p] of n.phases.entries()) {
    const w = web.phases[i], actual = mapped.slice(p.instruction_start, p.instruction_end).map(r => r.site);
    const expected = web.instructions.slice(w.instruction_start, w.instruction_end).map(r => r.site);
    const differences = [];
    for (const [name, value] of Object.entries(w.banks)) {
      const raw = p.snapshot.banks[name], native = name === '_switchMap' ? raw.slice(0, 16) : raw;
      if (native !== value) differences.push({ field: name, native, web: value });
    }
    const tail = p.snapshot.banks._switchMap.slice(16), tailZero = /^0{104}$/.test(tail);
    const hasWorld = i > 0 && Object.hasOwn(job.actions[i - 1], 'world');
    const edges = n.observed_calls.filter(c => c.phase === p.id && c.name === 'EventMgr_onMsgMoveEdge');
    const selectedEqual = !hasWorld || (w.edge !== undefined
      ? p.can_move_edge === 1 && edges.length === 1 && edges[0].args[0] === w.edge
      : p.can_move_edge === 0 && (w.hit ? p.selected_event === w.hit.eventId : (p.selected_event | 0) < 0));
    rows.push({ id: p.id, map: p.snapshot.state.map, map_equal: p.snapshot.state.map === w.map,
      native_frames: p.frames, native_instructions: actual.length, web_instructions: expected.length,
      instruction_sequence_equal: same(actual, expected), selected_event_equal: selectedEqual,
      native_selected_event: hasWorld ? p.selected_event | 0 : null, web_hit: w.hit,
      ...(w.edge === undefined ? {} : { web_edge: w.edge, native_edge: edges.length === 1 ? edges[0].args[0] : null }),
      can_move_edge: hasWorld ? p.can_move_edge : null, banks_compared: Object.keys(w.banks).length,
      bank_differences: differences, native_minimap_tail_zero: tailZero, native_minimap_tail_hex: tail });
  }
  const maps = n.observed_calls.filter(c => c.name === 'onMsgLoadMap').map(c => c.args[0]);
  const menu = [];
  assert.deepEqual((web.menu ?? []).map(p => p.phase), job.actions.filter(a => a.keys).map(a => String(a.id)));
  for (const a of job.actions.filter(a => a.keys)) {
    const w = web.menu?.find(p => p.phase === String(a.id)); assert.ok(w, 'Missing web menu boundary');
    const p = n.key_steps.filter(p => p.phase === String(a.id)).at(-1).after;
    const differences = [];
    for (const [name, value] of Object.entries(w.banks)) {
      const raw = p.banks[name], native = name === '_switchMap' ? raw.slice(0, 16) : raw;
      if (native !== value) differences.push({ field: name, native, web: value });
    }
    const selected = Buffer.from(p.menu._iSelCursorIdx, 'hex').readInt32LE();
    if (p.cursor_type !== w.cursor_type) differences.push({ field: 'cursor_type', native: p.cursor_type, web: w.cursor_type });
    if (selected !== w.selected_cursor) differences.push({ field: 'selected_cursor', native: selected, web: w.selected_cursor });
    menu.push({ phase: String(a.id), keys: a.keys, fields_compared: 14, native_cursor_type: p.cursor_type,
      web_cursor_type: w.cursor_type, native_selected_cursor: selected, web_selected_cursor: w.selected_cursor,
      native_use: p.banks._useData, web_use: w.banks._useData,
      native_minimap_tail_zero: /^0{104}$/.test(p.banks._switchMap.slice(16)), differences });
  }
  const structural = same(maps, web.maps) && rows.every(r => r.map_equal && r.instruction_sequence_equal && r.selected_event_equal && r.native_minimap_tail_zero)
    && menu.every(r => r.native_minimap_tail_zero);
  const transfers = compareStoryTransfers(n, web);
  return { ...trace, rows, native_map_loads: maps, web_map_loads: web.maps, structural_equal: structural,
    bank_differences: rows.reduce((a, r) => a + r.bank_differences.length, 0), mapped,
    unique_native_sites: new Set(mapped.map(r => JSON.stringify(r.site))).size,
    ...(menu.length ? { menu, menu_key_frames: n.key_steps.length, menu_differences: menu.reduce((a, r) => a + r.differences.length, 0) } : {}),
    ...(transfers.length ? { transfers, transfer_differences: transfers.reduce((a, r) => a + r.differences.length, 0) } : {}) };
}

export function runNativeStory(root, job, output, onProgress = null) {
  assert.ok(!existsSync(output), 'Fresh evidence path required');
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  return new Promise((done, reject) => {
    const child = spawn(python, [resolve(HERE, 'rop1_native_story_cpu.py'), '--root', resolve(root), '--output', resolve(output)],
      { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let stderr = '', stdout = '';
    child.stdout.on('data', x => {
      stdout += x; const lines = stdout.split(/\r?\n/); stdout = lines.pop();
      if (onProgress) for (const line of lines) {
        try { const event = JSON.parse(line); if (event.progress === 'story-boundary') onProgress(event); }
        catch { /* Human progress is not an evidence channel; raw output is verified below. */ }
      }
    });
    child.stderr.on('data', x => { stderr += x; }); child.on('error', reject);
    child.on('close', code => { if (!existsSync(output)) return reject(new Error(`Story CPU did not save evidence (${code}): ${stderr}`));
      const n = JSON.parse(readFileSync(output));
      if (code || n.status !== 'STORY_BOUNDARIES_REACHED') return reject(new Error(`Story CPU incomplete: ${n.error}; ${stderr}`));
      done(n); });
    child.stdin.on('error', reject); child.stdin.end(JSON.stringify(job));
  });
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
async function main() {
  let root = process.cwd(), output, route = 'opening'; const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const k = args[i];
    assert.ok(['--root', '--output', '--route'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const value = args[++i]; if (k === '--route') { assert.ok(['opening', 'first-room', 'early-rooms', 'chapter-approach'].includes(value)); route = value; }
    else if (k === '--root') root = resolve(value); else output = resolve(value);
  }
  assert.ok(output && !existsSync(output));
  for (const cadence of [1, 4]) assert.ok(!existsSync(`${output}.native-${cadence}.json`));
  const start = performance.now(), before = fingerprint(root), files = objectRunnerFiles();
  const planPath = resolve(root, 'tests/headless/first-chapter-data.mjs'), planBytes = readFileSync(planPath);
  const { FIRST_CHAPTER_ROUTE } = await import(pathToFileURL(planPath).href);
  const chapter = route === 'chapter-approach', earlyRooms = route === 'early-rooms' || chapter, firstRoom = route !== 'opening';
  const prefix = plain(FIRST_CHAPTER_ROUTE.slice(0, chapter ? 101 : earlyRooms ? 20 : firstRoom ? 7 : 2));
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const actions = chapter ? chapterApproachActions(prefix, m.originalContext) : earlyRooms ? earlyRoomsActions(prefix)
    : firstRoom ? firstRoomActions(prefix) : openingActions(prefix);
  const contract = nativeStoryContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const menuContract = firstRoom ? nativeStoryMenuContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))) : null;
  const mergeContract = earlyRooms ? nativeStoryMergeContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))) : null;
  const chapterContract = chapter ? nativeStoryChapterContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))) : null;
  const jobs = [1, 4].map(confirm_every => ({ job: { start_map: 105, max_frames: chapter ? 3000 : 1500, step_ms: 55, confirm_every,
    ...(chapter ? { host_call_limit: 80000000 } : {}), actions },
    path: `${output}.native-${confirm_every}.json`, error: null }));
  await Promise.all(jobs.map(async j => { try {
    j.web = replayWebStory(m, corpus, j.job, prefix);
    const n = await runNativeStory(root, j.job, j.path,
      progress => console.log(JSON.stringify({ cadence: j.job.confirm_every, ...progress })));
    if (chapter) assert.equal(n.story_observer_version, 2);
    j.sha256 = sha(readFileSync(j.path)); j.runtime = n.runtime_before; j.boot_banks = n.boot_banks;
    j.comparison = compareNativeStory(m, corpus, n, j.web, j.job);
  } catch (e) { j.error = e.stack; }
  console.log(JSON.stringify({ phase: 'original-story', cadence: j.job.confirm_every, error: j.error, comparison: j.comparison && { calls: j.comparison.calls, frames: j.comparison.frames, structural_equal: j.comparison.structural_equal, bank_differences: j.comparison.bank_differences } })); }));
  const after = fingerprint(root), filesAfter = objectRunnerFiles();
  const sealed = before.fingerprint === after.fingerprint && same(files, filesAfter) && sha(planBytes) === sha(readFileSync(planPath));
  const compared = jobs.every(j => !j.error && j.comparison), differences = jobs.reduce((a, j) => a + (j.comparison?.bank_differences ?? 0), 0);
  const menuDifferences = jobs.reduce((a, j) => a + (j.comparison?.menu_differences ?? 0), 0);
  const transferDifferences = jobs.reduce((a, j) => a + (j.comparison?.transfer_differences ?? 0), 0);
  const cadenceEqual = compared && same(jobs[0].comparison.mapped.map(r => r.site), jobs[1].comparison.mapped.map(r => r.site))
    && same(jobs[0].comparison.rows.map(r => r.bank_differences), jobs[1].comparison.rows.map(r => r.bank_differences))
    && same(jobs[0].comparison.menu, jobs[1].comparison.menu) && same(jobs[0].comparison.transfers, jobs[1].comparison.transfers);
  const status = !sealed || !compared ? 'INCOMPLETE' : jobs.some(j => !j.comparison.structural_equal) || !cadenceEqual || differences || menuDifferences || transferDifferences
    ? 'DECLARED_STORY_DIFFERENCES_FOUND' : 'DECLARED_STORY_PROJECTION_MATCHED';
  const result = { schema_version: 1, pack: 1, audit_kind: chapter ? 'original-owner-stateful-first-chapter-approach'
    : earlyRooms ? 'original-owner-stateful-early-room-merges-and-exits'
    : firstRoom ? 'original-owner-stateful-first-room-use-transfer-exit' : 'original-owner-stateful-opening-and-two-earned-inspections',
    status, full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, runner_files_before: files, runner_files_after: filesAfter,
    runner_sha256: sha(JSON.stringify(files)), sealed, plan_sha256: sha(planBytes), prefix,
    original: { ...ORIGINAL, map_digest: corpus.raw_map_digest }, contract, ...(firstRoom ? { menu_contract: menuContract } : {}),
    ...(earlyRooms ? { merge_contract: mergeContract } : {}), ...(chapter ? { chapter_contract: chapterContract } : {}), jobs, cadence_equal: cadenceEqual,
    summary: { jobs: jobs.length, compared_jobs: jobs.filter(j => j.comparison).length, parallelism: 2,
      phases: jobs.reduce((a, j) => a + (j.comparison?.rows.length ?? 0), 0),
      native_calls: jobs.reduce((a, j) => a + (j.comparison?.calls ?? 0), 0),
      native_frames: jobs.reduce((a, j) => a + (j.comparison?.frames ?? 0), 0),
      native_instruction_observations: jobs.reduce((a, j) => a + (j.comparison?.mapped.length ?? 0), 0),
      bank_differences: differences, ...(firstRoom ? { menu_differences: menuDifferences,
        native_menu_key_frames: jobs.reduce((a, j) => a + (j.comparison?.menu_key_frames ?? 0), 0) } : {}),
      ...(chapter ? { transfer_differences: transferDifferences } : {}),
      unique_sites: compared ? new Set(jobs.flatMap(j => j.comparison.mapped.map(r => JSON.stringify(r.site)))).size : null },
    limits: ['Explicit original API bootstrap/map105 load, not Android/title/new-game menu startup parity',
      chapter ? 'Opening and101 actual input actions through map17 BEFORE first minigame request; not minigame execution or whole chapter completion'
        : earlyRooms ? 'Opening and twenty actual input actions through two merges and entry to map3; no injected script, queue, switch, inventory or result'
        : firstRoom ? 'Only opening and seven first-room actions through use, transfer and exit; no injected script, queue, switch, inventory or result'
        : 'Only opening and the first two earned inspections; no injected script, queue, switch, inventory or result',
      'World integer coordinates and original Cursor OK API are supplied; not OS pointer/key translation',
      'Web uses actual GameSession/actions with render acknowledgements, not the app animation/audio host or identical frame pacing',
      'Web character catalog functions match app constructor wiring; no expected character banks are supplied',
      'Native menu keys execute original menu owners; web action facade comparison does not establish whole app menu rendering/input parity',
      'Twelve logical state banks are compared; the native minimap tail is a zero control, not an invented web bank',
      'Raw use-data differences are preserved, not normalized or automatically declared a visible gameplay defect',
      'Original process/render executes, but final pixels, decoded sound and arbitrary timing/branches remain unproven'],
    duration_ms: Math.round(performance.now() - start) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status, sealed, summary: result.summary, cadence_equal: cadenceEqual, duration_ms: result.duration_ms }));
  process.exitCode = status === 'INCOMPLETE' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
