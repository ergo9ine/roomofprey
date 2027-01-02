#!/usr/bin/env node
// Input-earned mini frames, actual native MainFrame owner + mounted web view.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, ENTRY, loadMiniExitModules, createMiniExitHost } from './rop1-mini-exit-fast-audit.mjs';
import { createRasterMiniEnvironment } from './rop1-ui-cpu-audit.mjs';
import { cycleMiniPlan } from './rop1-native-cycle-review.mjs';
import { wallKeys } from './rop1-native-wall-story-review.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';
import { runCpuJob, nativeFrameBytes, compare565, sha, saveNativeFrame, canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const DATA = [['_iIDMiniBreak', 68, 12], ['_iIDMiniDry', 392, 165], ['_iIDMiniPuz', 10, 10],
  ['_iIDMiniSla', 26, 26], ...Array.from({ length: 3 }, () => ['_iIDMiniLock', 8, 7])];
const taps = keys => keys.map(key => ({ key, frames: 1 }));

export function miniActionCases() {
  const cases = Array.from({ length: 7 }, (_, id) => {
    const ops = id === 0 ? taps(wallKeys().slice(0, -1)) : id === 6
      ? taps([53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53])
      : cycleMiniPlan(id).slice(0, -1);
    // Deliberately stop BEFORE result/return acknowledgement: owner handoff is
    // a separate audit, never compare a stale web canvas with a room frame.
    return { name: `${id}-${id === 3 ? 'travel' : 'solution'}`, id, step_ms: 55, ops };
  });
  for (const id of [2, 4, 5, 6]) cases.push({ name: `${id}-wrong-answer`, id, step_ms: 55, ops: taps([53, -5]) });
  return cases;
}

// Separate opt-in cases: exercise consecutive scheduled renders with no input,
// both underneath the instruction popup and after actual confirmation.
export function miniIdleCases() {
  return Array.from({ length: 7 }, (_, id) => ({ name: `${id}-idle-phases`, id, step_ms: 55,
    ops: [{ key: null, frames: 12 }, { key: 53, frames: 1 }, { key: null, frames: 12 }] }));
}

// Opt-in component histories, not fresh-game/outcome/OS-key-repeat claims.
export function miniId4InvalidCase() {
  return { name: '4-invalid1-unreleased-consume-release', id: 4, step_ms: 55,
    ops: [{ key: 53, frames: 1 }, { key: 49, frames: 3 }, { key: null, frames: 1 }] };
}
export function miniId5InvalidCase() {
  return { name: '5-invalid-nine-held-release-recovery', id: 5, step_ms: 55,
    ops: [{ key: 53, frames: 1 }, { key: 57, frames: 20 }, { key: 50, frames: 1 },
      { key: null, frames: 1 }, { key: 50, frames: 1 }] };
}
function invalidCaseSpec(plan) {
  const recipe = plan.name === miniId4InvalidCase().name ? miniId4InvalidCase()
    : plan.name === miniId5InvalidCase().name ? miniId5InvalidCase() : null;
  if (!recipe) return null;
  assert.deepEqual(plan, recipe, 'exact opt-in invalid-input recipe');
  return { recipe, digit: String.fromCharCode(recipe.ops[1].key),
    labels: ['intro', ...recipe.ops.flatMap((op, i) => Array.from({ length: op.frames }, (_, f) => `op-${i}-frame-${f}`))] };
}
export function guardInvalidMiniCapture(plan, label, index, nativeState, webState) {
  const spec = invalidCaseSpec(plan); if (!spec) return;
  assert.ok(Number.isInteger(index) && index >= 0 && index < spec.labels.length, 'invalid-input capture index');
  assert.equal(label, spec.labels[index], 'invalid-input capture label');
  for (const [owner, state] of [['native', nativeState], ['web', webState]]) {
    assert.equal(state.id, plan.id, owner + ' invalid-input mini owner');
    assert.equal(state.popup, index === 0 ? 0 : -1, owner + ' invalid-input popup');
    assert.ok(Number.isInteger(state.selectedDigit) && state.selectedDigit >= 0 && state.selectedDigit < 3, owner + ' digit selection shape');
    assert.ok(Array.isArray(state.digits) && state.digits.length === 3
      && state.digits.every(d => Number.isInteger(d) && d >= 0 && d <= 9), owner + ' digit shape');
  }
}

function sameDescriptor(a, b) {
  if (!a || !b) return a === b;
  const keys = Reflect.ownKeys(a);
  return keys.length === Reflect.ownKeys(b).length
    && keys.every(k => Object.hasOwn(b, k) && Object.is(a[k], b[k]));
}
// A bounded protocol projection, not a lossless serializer of arbitrary objects.
// It reads data descriptors, never returned getters or inherited toJSON hooks.
function returnWitness(value) {
  if (value === undefined) return { kind: 'undefined' };
  if (value === null) return { kind: 'null', value: null };
  if (typeof value === 'boolean') return { kind: 'boolean', value };
  if (typeof value !== 'object') return { kind: typeof value };
  const keys = Reflect.ownKeys(value), fields = {};
  for (const name of ['handled', 'action']) {
    const d = Object.getOwnPropertyDescriptor(value, name);
    fields[name] = d && Object.hasOwn(d, 'value')
      ? (d.value === null ? { kind: 'null', value: null }
        : typeof d.value === 'boolean' ? { kind: 'boolean', value: d.value } : { kind: typeof d.value })
      : { kind: 'missing-or-accessor' };
  }
  return { kind: 'object', own_key_count: keys.length,
    own_keys: keys.slice(0, 8).map(k => typeof k === 'string' ? k : { kind: 'symbol' }), fields };
}

// Observe the real mounted listener and controller returns. DOM fixture return
// true, listener return undefined and routed handled:false are DISTINCT values.
// The stub stopPropagation callback only records calls; this is not OS bubbling.
export function dispatchUnhandledMiniPanelKey(host, plan, event, type, receipts,
  { emit = record => console.log(JSON.stringify({ mini_unhandled_input: record })) } = {}) {
  const spec = invalidCaseSpec(plan); assert.ok(spec, 'unhandled collector is opt-in case-only');
  assert.deepEqual(event, { key: spec.digit, code: 'Digit' + spec.digit, repeat: false }, 'exact unhandled digit event');
  assert.ok(type === 'keydown' || type === 'keyup');
  assert.ok(Array.isArray(receipts) && receipts.length < 2, 'bounded two-event protocol ledger');
  assert.equal(type, receipts.length === 0 ? 'keydown' : 'keyup', 'paired unhandled event order');
  assert.equal(typeof emit, 'function');
  const atMs = host.now();
  const record = { case: plan.name, id: plan.id, type, key: event.key, code: event.code, repeat: event.repeat,
    at_ms: atMs, at_ms_kind: typeof atMs !== 'number' ? typeof atMs : Number.isNaN(atMs) ? 'NaN'
      : atMs === Infinity ? '+Infinity' : atMs === -Infinity ? '-Infinity' : 'finite-number',
    callback_invocations: 0, route_invocations: 0, prevent_default_calls: 0, stop_propagation_calls: 0,
    listener_returns: [], routed_returns: [], listener_this_preserved: true, route_this_preserved: true,
    listener_event_preserved: true, route_event_preserved: true, dispatch_return: { kind: 'not-dispatched' },
    dispatch_threw: false, descriptors_restored: false, listener_references_restored: false };
  const restores = []; let panel, listeners, listenerSnapshot, controller, thrown, hasThrown = false, restoreError;
  const delivered = { ...event, type, bubbles: true,
    preventDefault() { record.prevent_default_calls++; }, stopPropagation() { record.stop_propagation_calls++; } };
  try {
    const panels = host.walk(e => (e.className ?? '').split(' ').includes('mg-root'));
    assert.equal(panels.length, 1, 'expected one actual mounted mini panel'); panel = panels[0];
    controller = host.mounted.controller;
    assert.ok(controller && typeof controller === 'object', 'actual mounted controller');
    const listDescriptor = Object.getOwnPropertyDescriptor(panel, '_listeners');
    assert.ok(listDescriptor && Object.hasOwn(listDescriptor, 'value') && Array.isArray(listDescriptor.value), 'reviewed DOM listener array required');
    listeners = listDescriptor.value; listenerSnapshot = [...listeners];
    const matches = listeners.filter(l => l.type === type);
    assert.equal(matches.length, 1, 'exactly one actual mounted key callback required');
    const listener = matches[0], listenerDescriptor = Object.getOwnPropertyDescriptor(listener, 'fn');
    const method = type === 'keydown' ? 'routeKeyEvent' : 'routeKeyUp';
    const routeDescriptor = Object.getOwnPropertyDescriptor(controller, method);
    for (const d of [listenerDescriptor, routeDescriptor])
      assert.ok(d && Object.hasOwn(d, 'value') && typeof d.value === 'function' && d.writable === true, 'own writable callback data descriptor required');
    const originalListener = listenerDescriptor.value, originalRoute = routeDescriptor.value;
    restores.push([controller, method, routeDescriptor], [listener, 'fn', listenerDescriptor]);
    Object.defineProperty(controller, method, { ...routeDescriptor, value: function (...args) {
      record.route_invocations++;
      record.route_this_preserved &&= this === controller;
      record.route_event_preserved &&= args.length === 1 && args[0] === delivered;
      assert.ok(record.route_invocations <= 2, 'bounded route callback observations');
      const result = Reflect.apply(originalRoute, this, args);
      record.routed_returns.push(returnWitness(result)); return result;
    } });
    Object.defineProperty(listener, 'fn', { ...listenerDescriptor, value: function (...args) {
      record.callback_invocations++;
      record.listener_this_preserved &&= this === panel;
      record.listener_event_preserved &&= args.length === 1 && args[0] === delivered;
      assert.ok(record.callback_invocations <= 2, 'bounded mounted callback observations');
      const result = Reflect.apply(originalListener, this, args);
      record.listener_returns.push(returnWitness(result)); return result;
    } });
    record.dispatch_return = returnWitness(panel.dispatchEvent(delivered));
  } catch (error) { record.dispatch_threw = true; thrown = error; hasThrown = true; }
  finally {
    for (const [object, key, descriptor] of [...restores].reverse()) {
      try { Object.defineProperty(object, key, descriptor); } catch (error) { restoreError ??= error; }
    }
    record.descriptors_restored = restores.length === 2 && restores.every(([o, k, d]) => sameDescriptor(Object.getOwnPropertyDescriptor(o, k), d));
    record.listener_references_restored = !!listeners && panel._listeners === listeners
      && listeners.length === listenerSnapshot.length && listeners.every((l, i) => l === listenerSnapshot[i]);
    receipts.push(record);
    // Preserve the observed receipt in raw stdout BEFORE any protocol denial.
    emit(record);
  }
  if (restoreError) throw restoreError;
  if (hasThrown) throw thrown;
  const expectedAt = 100000 + plan.step_ms * (type === 'keydown' ? plan.ops[0].frames : plan.ops[0].frames + plan.ops[1].frames);
  assert.ok(Number.isSafeInteger(record.at_ms) && record.at_ms === expectedAt, 'observed logical input time');
  assert.equal(record.descriptors_restored, true, 'callback descriptors restored');
  assert.equal(record.listener_references_restored, true, 'listener array and references restored');
  assert.deepEqual(record.dispatch_return, { kind: 'boolean', value: true }, 'DOM fixture return is not handled');
  assert.equal(record.callback_invocations, 1, 'actual key listener invocation count');
  assert.equal(record.route_invocations, 1, 'actual controller route invocation count');
  assert.ok(record.listener_this_preserved && record.route_this_preserved && record.listener_event_preserved && record.route_event_preserved, 'original this/args forwarded');
  assert.deepEqual(record.listener_returns, [{ kind: 'undefined' }], 'actual DOM listener return');
  const routed = record.routed_returns[0];
  if (type === 'keydown') {
    assert.equal(routed.kind, 'object'); assert.equal(routed.own_key_count, 2);
    assert.deepEqual([...routed.own_keys].sort(), ['action', 'handled']);
    assert.deepEqual(routed.fields, { handled: { kind: 'boolean', value: false }, action: { kind: 'null', value: null } }, 'actual routed unhandled result');
  } else assert.deepEqual(routed, { kind: 'boolean', value: false }, 'actual routed keyup result');
  assert.equal(record.prevent_default_calls, 0, 'unhandled event preventDefault count');
  assert.equal(record.stop_propagation_calls, 0, 'unhandled event stopPropagation count');
  return record;
}

export function miniScreenshotIndices(rows, { allShots = false } = {}) {
  assert.equal(typeof allShots, 'boolean');
  assert.ok(Array.isArray(rows) && rows.length > 0);
  return allShots ? rows.map((_, i) => i)
    : [...new Set([0, 1, rows.length - 1, rows.findIndex(r => r.differing_state_fields.length),
      rows.reduce((best, r, i) => r.different_pixels > rows[best].different_pixels ? i : best, 0)])].filter(i => i >= 0);
}

export function browserKey(id, key, popup) {
  // Native phone 2=up / 8=down vs intentional web PC-numpad convention.
  // Compare semantic arrows explicitly; this is NOT raw-key alias parity.
  let value;
  if (key === -5 || (popup !== -1 && key === 53)) value = 'Enter';
  else if (id !== 2 && [50, 56, 52, 54].includes(key)) value = ({ 50: 'ArrowUp', 56: 'ArrowDown', 52: 'ArrowLeft', 54: 'ArrowRight' })[key];
  else if (key === -16) value = 'Escape';
  else value = String.fromCharCode(key);
  return { key: value, code: /^[0-9]$/.test(value) ? `Digit${value}` : value, repeat: false };
}

function snapshotCommands(id, label) {
  const [symbol, allocation_size, size] = DATA[id];
  return [{ read: { symbol: '_iCurMiniIdx', size: 1 } },
    { read_heap: { symbol: '_iIDMiniInfo', allocation_size: 24, size: 13 } },
    { read_heap: { symbol, allocation_size, size } }, { frame: label }];
}

// This three-capture diagnosis uses the actual initial host render, not the
// extra zero-time RAF retained by the older, phase-unqualified recipes.
function wrongAnswerPhaseSpec(plan) {
  if (plan.name !== '2-wrong-answer') return null;
  assert.deepEqual(plan, { name: '2-wrong-answer', id: 2, step_ms: 55,
    ops: [{ key: 53, frames: 1 }, { key: -5, frames: 1 }] }, 'exact ID2 phase-qualified recipe');
  return { labels: ['intro', 'op-0-frame-0', 'op-1-frame-0'], clocks: [100050, 100105, 100160], frames: [1, 2, 3] };
}

export function guardMiniWrongAnswerCapturePhase(plan, label, index, nativePhase, webPhase) {
  const spec = wrongAnswerPhaseSpec(plan); if (!spec) return null;
  assert.ok(Number.isInteger(index) && index >= 0 && index < spec.labels.length, 'ID2 capture phase index');
  assert.equal(label, spec.labels[index], 'ID2 capture phase label');
  const expected = { clock_ms: spec.clocks[index], mainFrame: spec.frames[index] };
  assert.deepEqual(nativePhase, expected, 'original observed capture clock/mainFrame');
  assert.deepEqual(webPhase, expected, 'mounted web observed capture clock/gameFrame');
  return { native: nativePhase, web: webPhase, matched: true };
}

export function miniActionCommands(plan) {
  assert.ok(Number.isInteger(plan.id) && plan.id >= 0 && plan.id <= 6);
  const phaseSpec = wrongAnswerPhaseSpec(plan);
  const snapshot = label => {
    const commands = snapshotCommands(plan.id, label);
    if (phaseSpec) commands.splice(3, 0, { read: { symbol: 'mainFrame', size: 4 } });
    return commands;
  };
  const c = ROOM_BOOT.map(call => ({ call }));
  c.push({ clock_ms: 100000 }, { call: 'onMsgLoadMap', args: [ENTRY[plan.id].map] },
    { call: 'MiniGame_LoadMiniGame', args: [plan.id] }, { call: 'MiniGame_LoadRes' }, { call: 'MiniGame_SetElementFunc' },
    // A neutral release resets the cold native key gate without ID1's
    // OK-release side effect (3000ms grace, even without a prior press).
    // Other families retain their previously audited preparation input.
    { call: 'MiniGame_KeyReleased', args: [plan.id === 1 ? -3 : 53] });
  if (phaseSpec) c.push({ clock_ms: phaseSpec.clocks[0] });
  c.push({ call: 'MainFrame_Process' }, { call: 'MainFrame_Render' }, ...snapshot('intro'));
  let time = phaseSpec ? phaseSpec.clocks[0] : 100000;
  for (const [opIndex, op] of plan.ops.entries()) {
    assert.ok((op.key === null || Number.isInteger(op.key)) && Number.isInteger(op.frames) && op.frames > 0 && op.frames <= 100);
    if (op.key !== null) c.push({ call: 'MainFrame_KeyPressed', args: [op.key] });
    for (let f = 0; f < op.frames; f++) {
      time += plan.step_ms;
      c.push({ clock_ms: time }, { call: 'MainFrame_Process' }, { call: 'MainFrame_Render' },
        ...snapshot(`op-${opIndex}-frame-${f}`));
    }
    if (op.key !== null) c.push({ call: 'MainFrame_KeyReleased', args: [op.key] });
  }
  return c;
}

export function projectNativeMini(id, infoHex, dataHex) {
  const [,, size] = DATA[id];
  assert.match(infoHex, /^[0-9a-f]{26}$/); assert.match(dataHex, new RegExp(`^[0-9a-f]{${size * 2}}$`));
  const info = Buffer.from(infoHex, 'hex'), d = Buffer.from(dataHex, 'hex'), out = { id, popup: info.readInt8(12) };
  assert.ok([-1, 0, 2, 3].includes(out.popup));
  if (id === 0) { out.selected = d[1]; out.counters = [...d.subarray(2, 8)]; }
  else if (id === 1) {
    out.selected = d[0];
    out.heat = Array.from({ length: 6 }, (_, i) => Number(d.readBigInt64LE(8 + i * 8)));
    out.stages = Array.from({ length: 6 }, (_, i) => d.readInt8(158 + i));
    out.decayDelay = Array.from({ length: 6 }, (_, i) => Number(d.readBigInt64LE(56 + i * 8)));
  } else if (id === 2) out.board = [...d.subarray(0, 9)];
  else if (id === 3) {
    out.selectedLayer = d[0];
    out.positions = [0, 1, 2].map(i => ({ x: d.readInt16LE(2 + i * 2), y: d.readInt16LE(8 + i * 2) }));
    out.limits = [0, 1, 2].map(i => ({ x: d.readInt16LE(14 + i * 2), y: d.readInt16LE(20 + i * 2) }));
  } else { out.selectedDigit = d[0]; out.digits = [...d.subarray(1, 4)]; }
  return out;
}

export function miniStateFrames(native, id, { wrongAnswerPhase = false } = {}) {
  assert.equal(typeof wrongAnswerPhase, 'boolean');
  if (wrongAnswerPhase) assert.equal(id, 2, 'ID2 capture metadata decoder only');
  const rows = []; let current = [], phase = null, time = null;
  for (const o of native.observations) {
    if (wrongAnswerPhase && o.clock_ms !== undefined) {
      assert.ok(Number.isSafeInteger(o.clock_ms) && o.clock_ms >= 0, 'observed original capture clock');
      time = o.clock_ms;
    }
    if (wrongAnswerPhase && o.read?.symbol === 'mainFrame') {
      assert.equal(current.length, 3, 'capture metadata follows exactly three mini state reads');
      assert.equal(phase, null, 'exactly one mainFrame read per capture');
      assert.deepEqual(o.read, { symbol: 'mainFrame', size: 4 });
      assert.match(o.hex, /^[0-9a-f]{8}$/);
      assert.ok(Number.isSafeInteger(time), 'capture clock observation precedes mainFrame read');
      phase = { clock_ms: time, mainFrame: Buffer.from(o.hex, 'hex').readUInt32LE() };
      continue;
    }
    if (o.read || o.read_heap) current.push(o);
    if (!o.frame) continue;
    assert.equal(current.length, 3); assert.equal(current[0].read.symbol, '_iCurMiniIdx');
    assert.equal(Buffer.from(current[0].hex, 'hex').readInt8(), id, 'mini owner exited unexpectedly');
    assert.equal(current[1].read_heap.symbol, '_iIDMiniInfo'); assert.equal(current[2].read_heap.symbol, DATA[id][0]);
    for (const [r, extent] of [[current[1], 24], [current[2], DATA[id][1]]]) {
      assert.equal(r.allocation_size, extent); assert.ok(r.pointer >= 0x30000000 && r.pointer + extent <= 0x34000000);
    }
    if (wrongAnswerPhase) assert.ok(phase, 'each ID2 frame requires an observed mainFrame read');
    rows.push({ frame: o, state: projectNativeMini(id, current[1].hex, current[2].hex),
      ...(wrongAnswerPhase ? { capture_phase: phase } : {}) }); current = []; phase = null;
  }
  assert.equal(current.length, 0); assert.equal(phase, null); return rows;
}

export function verifyNativeCommands(native, commands) {
  assert.equal(native.status, 'CALLS_RETURNED'); assert.equal(native.error, null);
  assert.deepEqual(native.runtime_before, native.runtime_after);
  assert.equal(native.observations.length, commands.length);
  let time = 100000; const calls = [];
  commands.forEach((command, index) => {
    const observed = native.observations[index];
    if (command.call) { assert.equal(observed.call, command.call); calls.push({ name: command.call, args: command.args ?? [], at_ms: time }); }
    else if (command.clock_ms !== undefined) { assert.deepEqual(observed, command); time = command.clock_ms; }
    else if (command.frame) { assert.equal(observed.frame, command.frame); nativeFrameBytes(observed); }
    else if (command.watch) { assert.deepEqual(observed, command); }
    else if (command.read) { assert.deepEqual(observed.read, command.read); assert.match(observed.hex, new RegExp(`^[0-9a-f]{${command.read.size * 2}}$`)); }
    else if (command.read_heap) {
      assert.deepEqual(observed.read_heap, command.read_heap); assert.equal(observed.allocation_size, command.read_heap.allocation_size);
      assert.match(observed.hex, new RegExp(`^[0-9a-f]{${command.read_heap.size * 2}}$`));
    } else assert.fail('unreviewed cache command');
  });
  assert.deepEqual(native.calls.map(({ name, args, at_ms }) => ({ name, args, at_ms })), calls);
}

export function paintOuterArtControl(ctx, ui, hud) {
  // Decorations only. Repainting black bands would erase later content such
  // as the slate cancel icon, contaminating an otherwise matching frame.
  for (let k = 0; k < hud.HUD_DECO_COUNT; k++) for (const y of hud.HUD_DECO_Y)
    ctx.drawImage(ui[hud.HUD_CHILD_DECO], hud.HUD_DECO_X0 + hud.HUD_DECO_DX * k, y);
  for (const pos of hud.HUD_RULE_POS) ctx.drawImage(ui[hud.HUD_CHILD_RULE], pos.x, pos.y);
}

// Independent 8-bit control against the *report exporter's* round-to-full-range
// expansion. This is not yet proof of Android's actual RGB565 presentation.
// Keep these differences even when packing web pixels back to RGB565 matches.
export function compareExpanded565(native, rgba) {
  assert.equal(native.length, 240 * 400 * 2); assert.equal(rgba.length, 240 * 400 * 4);
  let different = 0, max = 0;
  for (let p = 0; p < 240 * 400; p++) {
    const value = native.readUInt16LE(p * 2), q = p * 4;
    const delta = Math.max(Math.abs(Math.round((value >>> 11) * 255 / 31) - rgba[q]),
      Math.abs(Math.round(((value >>> 5) & 63) * 255 / 63) - rgba[q + 1]),
      Math.abs(Math.round((value & 31) * 255 / 31) - rgba[q + 2]), 255 - rgba[q + 3]);
    if (delta) different++;
    max = Math.max(max, delta);
  }
  return { different_pixels: different, max_channel_delta: max };
}

// Keep receipts outside the thrown value: primitives cannot carry fields and
// frozen errors must stay untouched. Never invoke a thrown object's getters,
// toString or toJSON while constructing the JSON failure record.
function miniFailureRecord(caseName, error, inputReceipts) {
  const kind = error === null ? 'null' : typeof error;
  let text;
  if (kind === 'object' || kind === 'function') {
    try {
      for (const key of ['stack', 'message']) {
        const d = Object.getOwnPropertyDescriptor(error, key);
        if (d && Object.hasOwn(d, 'value') && typeof d.value === 'string') { text = d.value; break; }
      }
    } catch { /* An opaque/proxy thrown value still cannot discard receipts. */ }
    text ??= `${kind} thrown value (no own string stack/message)`;
  } else text = String(error);
  return { case: caseName, error: text, error_kind: kind,
    ...(inputReceipts.length ? { input_receipts: inputReceipts } : {}) };
}
export async function collectMiniCaseResult(caseName, compare) {
  assert.equal(typeof caseName, 'string'); assert.equal(typeof compare, 'function');
  const inputReceipts = [];
  try { return { value: await compare(inputReceipts) }; }
  catch (error) { return { failure: miniFailureRecord(caseName, error, inputReceipts) }; }
}

// Bounded CLI diagnostics only: no product state, clock samples or new calls.
export function emitMiniAuditPhase(phase, caseName = null, outcome = null,
  emit = line => console.error(line)) {
  const casePhase = ['native-case-start', 'native-case-complete', 'web-capture-start', 'web-capture-complete'].includes(phase);
  assert.ok(casePhase || ['before-fingerprint-start', 'before-fingerprint-complete', 'after-fingerprint-start', 'after-fingerprint-complete'].includes(phase));
  assert.ok(casePhase ? typeof caseName === 'string' && /^[0-6]-[a-z0-9-]{1,78}$/.test(caseName) : caseName === null);
  assert.ok(outcome === null || (phase === 'web-capture-complete' && ['success', 'failure'].includes(outcome)));
  assert.equal(typeof emit, 'function');
  const record = { phase, ...(casePhase ? { case: caseName } : {}), ...(outcome ? { outcome } : {}) };
  emit(JSON.stringify({ mini_audit_phase: record }));
  return record;
}

export function dispatchMiniPanelKey(host, event, type) {
  assert.ok(type === 'keydown' || type === 'keyup');
  const panels = host.walk(e => (e.className ?? '').split(' ').includes('mg-root'));
  assert.equal(panels.length, 1, 'expected one actual mounted mini panel');
  let handled = false;
  panels[0].dispatchEvent({ ...event, type, bubbles: true,
    preventDefault() { handled = true; }, stopPropagation() {} });
  // Keyup for tap-only families legitimately has no preventDefault. For keydown
  // do not silently accept a controller-only shortcut that skipped view effects.
  if (type === 'keydown') assert.ok(handled, `unhandled mounted mini key ${event.key}`);
  return handled;
}

async function compareCase(root, plan, native, directory, { allShots = false, inputReceipts = [] } = {}) {
  const invalidSpec = invalidCaseSpec(plan);
  const phaseSpec = wrongAnswerPhaseSpec(plan);
  const m = await loadMiniExitModules(root), host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const env = createRasterMiniEnvironment(root); let h;
  try {
    h = createMiniExitHost(host, m, env, plan.id, { beforeMount(c) {
      c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
    } });
    await env.raster.settle();
    assert.equal(h.walk(e => /불러오지 못|그림 일부가 없어|그림을 찾을 수 없|크기가 다릅니다/.test(e.textContent ?? '')).length, 0);
    const canvases = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400); assert.equal(canvases.length, 1);
    const canvas = canvases[0], ctx = canvas.getContext('2d'), source = miniStateFrames(native, plan.id,
      { wrongAnswerPhase: !!phaseSpec }), rows = [], pictures = [];
    const control = env.raster.createCanvas(240, 400), controlCtx = control.getContext('2d'), loader = new m.renderer.Renderer(control);
    const hudUi = await Promise.all(m.assets.groupChildren(m.manifest, 'p/_IMG_G_UI').map(i => loader.loadImage(i.src, i.format)));
    const hud = await import(pathToFileURL(resolve(root, 'src/platform/classic/native-hud.js')).href);
    const capture = label => {
      const n = source[rows.length]; assert.ok(n); assert.equal(n.frame.frame, label);
      const capturePhase = guardMiniWrongAnswerCapturePhase(plan, label, rows.length, n.capture_phase,
        phaseSpec ? { clock_ms: h.now(), mainFrame: h.ctx.gameFrame } : undefined);
      const snap = h.mounted.session.snapshot(), web = Object.fromEntries(Object.keys(n.state).map(k => [k, snap[k]]));
      guardInvalidMiniCapture(plan, label, rows.length, n.state, web);
      const differing_state_fields = Object.keys(n.state).filter(k => !isDeepStrictEqual(n.state[k], web[k]));
      const bytes = nativeFrameBytes(n.frame), rgba = ctx.getImageData(0, 0, 240, 400).data;
      controlCtx.clearRect(0, 0, 240, 400); controlCtx.drawImage(canvas, 0, 0); paintOuterArtControl(controlCtx, hudUi, hud);
      rows.push({ label, native_state: n.state, web_state: web, differing_state_fields,
        ...(capturePhase ? { capture_phase: capturePhase } : {}),
        comparison_kind: differing_state_fields.length ? 'STATE_DIVERGED_NOT_PURE_RENDERING' : 'OBSERVED_STATE_MATCHES',
        ...compare565(bytes, rgba), exported_rgba_control: compareExpanded565(bytes, rgba),
        outer_art_control: compare565(bytes, controlCtx.getImageData(0, 0, 240, 400).data) });
      pictures.push(canvas.toBuffer('image/png'));
    };
    if (!phaseSpec) h.advanceFrame(0);
    capture('intro');
    for (const [opIndex, op] of plan.ops.entries()) {
      const event = op.key === null ? null : browserKey(plan.id, op.key, h.mounted.session.popup);
      // ID1 uses the actual view's Enter fallback to its confirm button;
      // its paired keyup must record native grace even without a heat hold.
      // Do not bypass that panel path with a controller-only hold action.
      if (plan.id !== 1 && op.key === 53 && h.mounted.session.popup === 0) h.click('확인');
      else if (event) {
        if (invalidSpec && opIndex === 1) dispatchUnhandledMiniPanelKey(h, plan, event, 'keydown', inputReceipts);
        else dispatchMiniPanelKey(h, event, 'keydown');
      }
      for (let f = 0; f < op.frames; f++) { h.advanceFrame(plan.step_ms); capture(`op-${opIndex}-frame-${f}`); }
      if (event) {
        if (invalidSpec && opIndex === 1) dispatchUnhandledMiniPanelKey(h, plan, event, 'keyup', inputReceipts);
        else dispatchMiniPanelKey(h, event, 'keyup');
      }
    }
    assert.equal(rows.length, source.length); assert.equal(h.resolves.length, 0, 'plan must not acknowledge a result');
    if (invalidSpec) assert.equal(inputReceipts.length, 2, 'actual unhandled keydown/up receipts');
    const picks = miniScreenshotIndices(rows, { allShots });
    const screenshots = picks.map(index => {
      const base = `${plan.name}-${rows[index].label}`, original = resolve(directory, `${base}-native.png`), web = resolve(directory, `${base}-web.png`);
      saveNativeFrame(env.raster.api, source[index].frame, original); writeFileSync(web, pictures[index], { flag: 'wx' });
      return { index, label: rows[index].label, original, original_sha256: sha(readFileSync(original)), web, web_sha256: sha(pictures[index]) };
    });
    return { plan, entry: h.entry, rows, screenshots, ...(invalidSpec ? { input_receipts: inputReceipts } : {}), summary: { frames: rows.length,
      observed_state_equal: rows.filter(r => !r.differing_state_fields.length).length,
      equal_frames: rows.filter(r => r.different_pixels === 0).length,
      exported_rgba_control_equal: rows.filter(r => r.exported_rgba_control.different_pixels === 0).length,
      exported_rgba_control_differing_frame_pixels: rows.reduce((n, r) => n + r.exported_rgba_control.different_pixels, 0),
      outer_art_control_equal: rows.filter(r => r.outer_art_control.different_pixels === 0).length,
      differing_frame_pixels: rows.reduce((n, r) => n + r.different_pixels, 0) } };
  } finally { try { h?.close(); } finally { env.restore(); } }
}

export function parseMiniPixelOptions(args, root = process.cwd()) {
  let output, names, nativeAudit, allShots = false; const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--all-shots') { assert.ok(!seen.has(flag)); seen.add(flag); allShots = true; continue; }
    assert.ok(['--root', '--output', '--cases', '--native-audit'].includes(flag) && !seen.has(flag) && args[i + 1]); seen.add(flag);
    const value = args[++i]; if (flag === '--root') root = resolve(value); else if (flag === '--output') output = resolve(value);
    else if (flag === '--native-audit') nativeAudit = resolve(value); else names = value.split(',');
  }
  return { root, output, names, nativeAudit, allShots };
}
async function main() {
  const { root, output, names, nativeAudit, allShots } = parseMiniPixelOptions(process.argv.slice(2));
  const defaults = miniActionCases(), all = [...defaults, ...miniIdleCases(), miniId4InvalidCase(), miniId5InvalidCase()];
  const plans = names ? names.map(name => { const p = all.find(p => p.name === name); assert.ok(p); return p; }) : defaults;
  assert.ok(output && !existsSync(output) && plans.length && new Set(plans.map(p => p.name)).size === plans.length);
  const directory = `${output}.d`; assert.ok(!existsSync(directory)); mkdirSync(directory);
  emitMiniAuditPhase('before-fingerprint-start');
  const before = fingerprint(root), started = performance.now();
  emitMiniAuditPhase('before-fingerprint-complete');
  const apkPath = resolve(root, 'roomofprey1_64bit_v6.apk'), apkSha = sha(readFileSync(apkPath));
  const elfPath = resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'), elfSha = sha(readFileSync(elfPath));
  const runtimeFiles = new Map(); let cached, cachedSha;
  if (nativeAudit) {
    cachedSha = sha(readFileSync(nativeAudit)); cached = JSON.parse(readFileSync(nativeAudit));
    assert.equal(cached.audit_kind, 'original-arm-mini-input-earned-frame-comparison');
    assert.ok(['DIFFERENCES_FOUND', 'CHECKED_DOMAINS_MATCH'].includes(cached.status));
    assert.deepEqual(cached.failures, []); assert.equal(cached.source_before.fingerprint, cached.source_after.fingerprint);
  }
  const jobs = await runAuditPool(plans, 3, async plan => {
    let path, native; const commands = miniActionCommands(plan);
    emitMiniAuditPhase('native-case-start', plan.name);
    if (cached) {
      assert.deepEqual(cached.cases.find(c => c.plan.name === plan.name)?.plan, plan);
      const a = cached.native_artifacts.find(a => a.case === plan.name); assert.ok(a);
      path = a.path; assert.equal(sha(readFileSync(path)), a.sha256); native = JSON.parse(readFileSync(path));
    } else {
      path = resolve(directory, `${plan.name}-native.json`); native = await runCpuJob(root, commands, path);
    }
    assert.equal(native.apk_sha256, apkSha); assert.equal(native.guest_sha256, elfSha); verifyNativeCommands(native, commands);
    assert.equal(native.runtime_before.files[resolve(HERE, 'rop1_native_cpu.py')], sha(readFileSync(resolve(HERE, 'rop1_native_cpu.py'))));
    for (const [file, hash] of Object.entries(native.runtime_before.files)) {
      if (runtimeFiles.has(file)) assert.equal(runtimeFiles.get(file), hash);
      else { assert.equal(sha(readFileSync(file)), hash); runtimeFiles.set(file, hash); }
    }
    console.log(JSON.stringify({ [cached ? 'verified_cached_native' : 'finished_native']: plan.name }));
    emitMiniAuditPhase('native-case-complete', plan.name);
    return { path, native, hash: sha(readFileSync(path)) };
  });
  const failures = jobs.filter(j => j.error).map(j => ({ case: j.job.name, error: j.error })), cases = [];
  for (const j of jobs.filter(j => j.value)) {
    emitMiniAuditPhase('web-capture-start', j.job.name);
    const outcome = await collectMiniCaseResult(j.job.name,
      inputReceipts => compareCase(root, j.job, j.value.native, directory, { allShots, inputReceipts }));
    if (outcome.failure) failures.push(outcome.failure); else cases.push(outcome.value);
    emitMiniAuditPhase('web-capture-complete', j.job.name, outcome.failure ? 'failure' : 'success');
  }
  emitMiniAuditPhase('after-fingerprint-start');
  const after = fingerprint(root);
  emitMiniAuditPhase('after-fingerprint-complete');
  const summary = Object.fromEntries(['frames', 'observed_state_equal', 'equal_frames', 'outer_art_control_equal', 'differing_frame_pixels',
    'exported_rgba_control_equal', 'exported_rgba_control_differing_frame_pixels']
    .map(k => [k, cases.reduce((n, c) => n + c.summary[k], 0)]));
  const nativeUnchanged = sha(readFileSync(apkPath)) === apkSha && sha(readFileSync(elfPath)) === elfSha
    && [...runtimeFiles].every(([file, hash]) => sha(readFileSync(file)) === hash)
    && jobs.filter(j => j.value).every(j => sha(readFileSync(j.value.path)) === j.value.hash)
    && (!nativeAudit || sha(readFileSync(nativeAudit)) === cachedSha);
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-mini-input-earned-frame-comparison', full_pack_parity: 'NOT_PROVEN',
    status: failures.length || !nativeUnchanged || before.fingerprint !== after.fingerprint ? 'INCOMPLETE'
      : summary.differing_frame_pixels || summary.observed_state_equal !== summary.frames ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    primary_pixel_domain: 'RGB565LE; status covers this domain and observed state, not the RGBA export control or physical Android output',
    native_unchanged: nativeUnchanged, reused_native_audit: nativeAudit ? { path: nativeAudit, sha256: cachedSha } : null,
    source_before: before, source_after: after, planned_cases: plans.map(p => p.name), ...(allShots ? { all_shots: true } : {}), cases, summary, failures,
    native_artifacts: jobs.filter(j => j.value).map(j => ({ case: j.job.name, path: j.value.path, sha256: sha(readFileSync(j.value.path)),
      apk_sha256: j.value.native.apk_sha256, guest_sha256: j.value.native.guest_sha256 })), software_canvas_runtime: canvasRuntimeEvidence(),
    method: ['Native MainFrame_Process/Render dispatch actual mini owner; no extra standalone MiniGame_Process call',
      'All board/heat/counter/result states are input-earned; original allocator-bounded heap is read-only',
      'Mounted production web controller and painter, exactly one scheduler generation per supplied 55ms frame',
      'Only 2-wrong-answer compares raw native mainFrame and supplied clock to actual web gameFrame/clock at all three captures; no extra intro RAF',
      'ID1 cold gate uses neutral native release -3, not unmatched OK53; the release is preparation only and does not write dryer grace',
      'ID1 instruction confirmation dispatches actual panel Enter keydown/up; other instruction popups use their confirm button; subsequent keys dispatch through mounted panel listeners',
      'Native phone arrows are mapped to semantic browser arrow keys; intentional raw PC numpad inversion is not a defect',
      'Outer-art control adds only deco/rule images to the same web frame; never clears bands or later cancel content; no masking or tolerance',
      'Separate exported_rgba_control compares all four 8-bit channels against report PNG round(channel*255/31 or63); not verified Android presentation'],
    not_checked: ['Production Canvas popup fill, fallback font and arrow ARE captured; CSS/DOM composition, physical OS input, browser rasterization and audio are not',
      'Matching observed fields does not prove every internal animation field matches; state divergence is not automatically a drawing defect',
      'Other CLI recipes retain their previous cold clock/extra intro RAF and do not prove same global render phase or capture clock',
      'Native direct component loader and web supplied prior route bits; not full continuous earned story or every possible input/timing',
      'Result acknowledgement and room-owner handoff are excluded; final popup remains open'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary, failures, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : result.status === 'DIFFERENCES_FOUND' ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => {
  console.error(JSON.stringify({ mini_audit_cli_failure: miniFailureRecord('cli', error, []) })); process.exitCode = 2;
});
