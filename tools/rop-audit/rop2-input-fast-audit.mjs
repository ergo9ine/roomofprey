#!/usr/bin/env node

// Reviewed ARM-derived input oracle, not original CPU execution. Actual app
// listeners/wrappers are extracted verbatim; no browser/Android scheduling claim.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';
// The host's real input latch module (src/ui/rop2/keylatch.js) is bound
// verbatim; the router/key table lanes are loaded from the audited root.
import * as latchModule from '../../src/packs/rop2/presentation/ui/key-latch.js';
import { getActiveRoP2PatchPolicy } from '../../src/packs/rop2/domain/patches/policy.js';
import { createRop2HostState } from '../../src/packs/rop2/adapters/state.js';
import { createRop2MinigamesHost } from '../../src/packs/rop2/adapters/minigames.js';
import { createRop2FrameLoopHost } from '../../src/packs/rop2/adapters/frame-loop.js';
import { createRop2InputRouterHost } from '../../src/packs/rop2/adapters/input-router.js';
import { eventLogicalPoint, isPrimaryPointerButton } from '../../src/runtime/shell.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOTS = new Set();
const NOKEY = -9999;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const int32 = (n) => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647;
/** Default modular host lanes (the unit tests run against this checkout). */
const DEFAULT_HOST_MODULES = {
  latch: latchModule,
  shell: { eventLogicalPoint, isPrimaryPointerButton },
  hostState: { createRop2HostState },
  minigames: { createRop2MinigamesHost },
  frameLoop: { createRop2FrameLoopHost },
  inputRouter: { createRop2InputRouterHost },
};

export function readNativeInputTables(native) {
  const x = Array.from({ length: 3 }, (_, i) => native.read(0x8d4cc + 2 * i, 2).readInt16LE());
  const y = Array.from({ length: 3 }, (_, i) => native.read(0x8d4d4 + 2 * i, 2).readInt16LE());
  assert.deepEqual(x, [-24, 1, 26]);
  assert.deepEqual(y, [-13, 13, 39]);
  // Whole ELF is pinned by readReviewedRop2Native. Also retain the exact
  // reviewed instruction ranges, without deriving an oracle from web tables.
  const ranges = [[0x5ba4c, 60], [0x640d4, 88], [0x643e8, 1868], [0x67d40, 116], [0x67f98, 1644], [0x68604, 88]];
  return { x, y, reviewed_ranges_sha256: Object.fromEntries(ranges.map(([va, size]) => [va.toString(16), sha(native.read(va, size))])) };
}

// MainFrame_isPointInZone @5ba4c: <=left+width, <=top+height (not -1).
const contains = (x, y, left, top, width, height) => x >= left && y >= top && x <= left + width && y <= top + height;

export function nativeTouch(state, x, y, tables, { pending = NOKEY, attempts } = {}) {
  const { slot, popup } = state;
  if (!Number.isInteger(slot) || slot < 0 || slot > 9 || !['intro', 'play', 'success', 'failure'].includes(popup)
      || !Number.isInteger(x) || !Number.isInteger(y) || x < -32768 || x > 32767 || y < -32768 || y > 32767 || !int32(pending)) {
    throw new RangeError('Unreviewed touch state / signed-16 coordinates / int32 pending key');
  }
  let cursor = state.cursor ?? null, key = pending;
  const post = (k) => { if (attempts) attempts.push(k); if (key === NOKEY) key = k; };
  const result = () => ({ key: key === NOKEY ? null : key, cursor });
  // Origin=(120,200), LCD width=240. These constants are the reviewed device
  // instance, not a claim about arbitrary screen sizes or origin overrides.
  if (popup !== 'play') { post(-5); return result(); } // 6440c..64560
  if (slot === 0 || slot === 1) {
    if (!Number.isInteger(cursor) || cursor < 0 || cursor > 3) throw new RangeError('Unreviewed Ana cursor');
    if (contains(x, y, 88, 259, 43, 15)) { post(-5); return result(); }
    for (let row = 0; row < 4; row += 1) {
      if (contains(x, y, 0, 172 + 21 * row, 240, 21) && cursor !== row) {
        cursor = row; return result(); // 64920 ->64afc; selected row DOES NOT break
      }
    }
    // ALL left rows precede ALL right rows. Original can post twice in the
    // overlap, but KeyPressed @640d4 keeps only the first pending key.
    for (let row = 0; row < 4; row += 1) if (contains(x, y, 95, 179 + 21 * row, 24, 15)) post(-3);
    for (let row = 0; row < 4; row += 1) if (contains(x, y, 115, 179 + 21 * row, 24, 15)) post(-4);
  } else if (slot === 2 || slot === 3) {
    for (let i = 0; i < 9; i += 1) {
      if (contains(x, y, 108 + tables.x[i % 3], 188 + tables.y[Math.floor(i / 3)], 24, 24)) { post(49 + i); break; }
    }
    // 64ad8 returns to CLR/OK tests even after a digit hit.
    if (contains(x, y, 107, 256, 20, 11)) post(-16);
    else if (contains(x, y, 130, 254, 25, 14)) post(-5);
  } else if (slot === 4 || slot === 8) {
    for (let i = 0; i < 12; i += 1) {
      if (contains(x, y, 75 + 31 * (i % 3), 133 + 29 * Math.floor(i / 3), 29, 27)) {
        post(i < 9 ? 49 + i : i === 9 ? 42 : i === 10 ? 48 : 35); break;
      }
    }
  } else if (slot === 5) post(-5);
  else if (slot === 6 || slot === 9) {
    if (contains(x, y, 62, 276, 40, 24)) post(-3);
    else if (contains(x, y, 136, 276, 40, 24)) post(-4);
  } else {
    if (!Number.isInteger(cursor) || cursor < 0 || cursor > 15) throw new RangeError('Unreviewed Puzzle cursor');
    for (let i = 0; i < 16; i += 1) {
      if (contains(x, y, 52 + 34 * (i % 4), 117 + 34 * Math.floor(i / 4), 34, 34)) { cursor = i; post(-5); break; }
    }
    if (contains(x, y, 95, 278, 50, 20)) post(-16); // original continues after cell hit
  }
  return result();
}

export function nativeLatch(pending, key) {
  if (!int32(pending) || !int32(key)) throw new RangeError('Key latch takes int32 values');
  return pending === NOKEY ? key : pending; // 640ec/f0/f4: compare + STREQ
}

export function nativeDigiTimeline(events) {
  let pending = NOKEY, count = 0;
  const digits = [-1, -1, -1], trace = [];
  for (const event of events) {
    if (event.type === 'down') {
      if (!KEYS.includes(event.key)) throw new RangeError('Digi timeline reviews digit keys 1..9 only');
      pending = nativeLatch(pending, event.key.charCodeAt(0));
    } else if (event.type === 'up') pending = NOKEY; // 6411c, not claimed as web keyup test
    else if (event.type === 'frame') {
      // 6827c..682c4: append 1..9 iff count<=2. KeyProc clears pending @68084.
      if (pending >= 49 && pending <= 57 && count <= 2) digits[count++] = pending - 48;
      pending = NOKEY;
    } else throw new RangeError('Unreviewed input event');
    trace.push({ event, pending, count, digits: [...digits] });
  }
  return { count, digits, trace };
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) { for (const child of value) if (child?.type) walk(child, visit); }
    else if (value?.type) walk(value, visit);
  }
}

export function extractInputHost(source, extraSources = []) {
  const texts = Array.isArray(source) ? source : [source, ...extraSources];
  const wanted = new Set(['rop2MiniStep', 'runRop2GameSlice', 'rop2MiniKeyForEvent', 'runRoP2SoftkeyTap',
    'handleRoP2SoftkeyTap', 'routeRoP2LogicalTap', 'clampTouchToFrame', 'isPrimaryPointerButton',
    'hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive', 'handleRop2Keydown']);
  const found = new Map(), listeners = [];
  for (const text of texts) {
    const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true });
    walk(ast, (node) => {
      if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
        if (found.has(node.id.name)) throw new Error(`Duplicate host function ${node.id.name}`);
        found.set(node.id.name, text.slice(...node.range));
      }
      if (node.type !== 'CallExpression') return;
      const listener = keydownListener(node);
      if (!listener) return;
      let matching = false;
      walk(listener, (child) => {
        if (child.type !== 'CallExpression') return;
        const name = child.callee?.name;
        if (name === 'rop2MiniKeyForEvent' || name === 'handleRop2Keydown') matching = true;
      });
      if (matching) listeners.push(text.slice(...listener.range));
    });
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`Missing host seam ${name}`);
  if (listeners.length !== 1) throw new Error(`Expected one actual minigame keydown listener; found ${listeners.length}`);
  found.set('keydownListener', listeners[0]);
  return { source: [...found.values()].join('\n'), hashes: Object.fromEntries([...found].map(([name, text]) => [name, sha(text.replace(/\r\n/g, '\n'))])) };
}

/**
 * The listener argument of a keydown wiring call: either
 * `*.addEventListener('keydown', cb)` or `bindRop2Listener(target, 'keydown', cb)`.
 * @param {any} node
 * @returns {any | null}
 */
function keydownListener(node) {
  const callee = node.callee;
  if (callee?.type === 'MemberExpression' && callee.property?.name === 'addEventListener'
    && node.arguments[0]?.value === 'keydown') return node.arguments[1] ?? null;
  if (callee?.type === 'Identifier' && callee.name === 'bindRop2Listener'
    && node.arguments[1]?.value === 'keydown') return node.arguments[2] ?? null;
  return null;
}

function makeState(rules, slot, popup = 'play', cursor) {
  let state = rules.createMiniGame(slot, { answer: slot === 2 || slot === 3 ? [9, 6, 1] : [1, 2, 3, 4], rng: (lo) => lo, nowMs: 0 });
  if (popup === 'play') state = rules.stepMiniGame(state, -5).state;
  else state.popup = popup;
  if (cursor !== undefined && cursor !== null) state.cursor = cursor;
  return state;
}

export function inputHostHarness(host, rules, hostModules = DEFAULT_HOST_MODULES) {
  void host;
  // Every real RoP2 adapter implements the uniform lifecycle (mount / tick /
  // stepFrame / ...); the slice below steps gameover and credits explicitly,
  // so the stubs must expose stepFrame as the production owners do.
  const noop = () => {}, surface = { tick: noop, stepFrame: noop, status: () => ({ mounted: false }) }, delivered = [], walks = [];
  const canvas = { width: 240, height: 400, dataset: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) };
  // ONE shared _iKeyCode/_tPoint latch (the host's rop2KeyLatch): a tap only
  // stores the point, the next frame (rop2GameSlice) walks + posts + KeyProcs.
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    state: hostModules.hostState.createRop2HostState(),
  };
  const latch = c.state.input.keyLatch;
  Object.assign(latch, hostModules.latch.createRoP2KeyLatch());
  // The production policy is process-wide (see session.js): expose it live so
  // `withStrictOriginalPolicyAsync` callers are honoured accurately.
  Object.defineProperty(c, 'patchPolicy', { enumerable: true, get: () => getActiveRoP2PatchPolicy() });
  c.state.session.gameStarted = true;
  c.state.session.sessionObj = { minigameAdvanceClock: noop };
  c.rop2 = {
    session: { snapshot: () => ({ wait: 'minigame' }), minigameAdvanceClock: noop },
    content: null,
    appHidden: false,
    menuLoading: null,
  };
  c.state.menu.active = { isOpen: () => false };
  c.state.qm.active = null;
  c.state.session.host = {
    audio: { noteGesture: noop, handle: noop },
    title: surface, select: surface, acquisition: surface, gameover: surface, credits: surface,
  };
  c.state.session.collectionHub = surface;
  c.rop2Status = noop;
  c.rop2EventTouchFrameHead = noop;
  c.rop2QmClosedTapFrameHead = noop;
  c.rop2VmFn = () => noop;
  c.rop2PublishWaitState = noop;
  c.rop2ConsumeMenuHandoff = noop;
  c.rop2WorldSaveAdvance = noop;
  c.rop2CollectionSaveAdvance = noop;
  c.rop2FinishWorldDispatchJournal = noop;
  c.syncRoP2SurfaceTransitions = noop;
  c.drainRop2Audio = noop;
  c.applyPointer = (...args) => { const r = rules.applyPointer(...args); walks.push({ key: r.key, cursor: r.state.cursor ?? null }); return r; };
  c.stepMiniGame = (s, input, opts) => {
    if (input?.type === 'key') delivered.push({ key: input.key, cursor: s.cursor ?? null });
    return rules.stepMiniGame(s, input, opts);
  };
  // The pack-2 browser binding (browser-ports.js projectClientPoint): identity
  // surface geometry + the pack-2 frame clamp.
  c.eventLogicalPoint = (event) => hostModules.shell.eventLogicalPoint(event, 240, 400, { surface: canvas, packId: 2 });
  c.isPrimaryPointerButton = hostModules.shell.isPrimaryPointerButton;
  hostModules.minigames.createRop2MinigamesHost(c);
  hostModules.frameLoop.createRop2FrameLoopHost(c);
  hostModules.inputRouter.createRop2InputRouterHost(c);
  return { canvas, delivered, walks, latch,
    state: () => c.state.mini.active.state,
    frame: () => c.rop2GameSlice(),
    reset(s) {
      assert.equal(c.state.input.softkeyTapBusy, false, 'Unsettled pointer');
      c.state.input.gesture.cancel();
      Object.assign(latch, hostModules.latch.createRoP2KeyLatch());
      delivered.length = 0;
      walks.length = 0;
      canvas.dataset = {};
      // firstRenderDone/slices: seeded harnesses already own a drawable record,
      // so handleRop2ActiveMinigameKey must accept intro/play keys immediately.
      c.state.mini.active = { state: s, clockMs: 0, sfxSent: false, firstRenderDone: true, slices: 1 };
    },
    key(key) {
      c.handleRop2Keydown({ key, target: null, preventDefault: noop, stopPropagation: noop });
    },
    keyUp() {
      hostModules.latch.rop2MiniGameKeyReleased(c.state.input.keyLatch, { policy: c.patchPolicy });
    },
    pointerNow(x, y, button = 0) {
      c.runRoP2SoftkeyTap({ clientX: x, clientY: y, button, pointerId: 1, pointerType: 'mouse', isPrimary: true });
    },
    async flush() {
      for (let i = 0; i < 16 && c.state.input.softkeyTapBusy; i += 1) await Promise.resolve();
      assert.equal(c.state.input.softkeyTapBusy, false, 'Actual async pointer wrapper settled');
      assert.equal(canvas.dataset.rop2SoftkeyError, undefined);
    },
  };
}

// Native zone boundaries + immediate neighbours and centres. Different from
// the full logical-grid audit: these run the actual pointer listener wrapper.
export function boundaryPoints(slot, tables) {
  let zones;
  if (slot < 2) zones = [[88, 259, 43, 15], ...Array.from({ length: 4 }, (_, i) => [0, 172 + i * 21, 240, 21]),
    ...[95, 115].flatMap((x) => Array.from({ length: 4 }, (_, i) => [x, 179 + i * 21, 24, 15]))];
  else if (slot < 4) zones = [...Array.from({ length: 9 }, (_, i) => [108 + tables.x[i % 3], 188 + tables.y[Math.floor(i / 3)], 24, 24]), [107, 256, 20, 11], [130, 254, 25, 14]];
  else if (slot === 4 || slot === 8) zones = Array.from({ length: 12 }, (_, i) => [75 + 31 * (i % 3), 133 + 29 * Math.floor(i / 3), 29, 27]);
  else if (slot === 5) zones = [];
  else if (slot === 6 || slot === 9) zones = [[62, 276, 40, 24], [136, 276, 40, 24]];
  else zones = [...Array.from({ length: 16 }, (_, i) => [52 + 34 * (i % 4), 117 + 34 * Math.floor(i / 4), 34, 34]), [95, 278, 50, 20]];
  const points = new Map();
  const add = (x, y) => points.set(`${x},${y}`, [x, y]);
  for (const [left, top, width, height] of zones) {
    for (const x of [left - 1, left, left + 1, left + Math.floor(width / 2), left + width - 1, left + width, left + width + 1]) {
      for (const y of [top - 1, top, top + 1, top + Math.floor(height / 2), top + height - 1, top + height, top + height + 1]) add(x, y);
    }
  }
  for (const point of [[0, 0], [239, 399], [-1, -1], [240, 400], [120, 200]]) add(...point);
  return [...points.values()];
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runInputAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM modules are cached');
  ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const tools = [fileURLToPath(import.meta.url), resolve(HERE, 'rop2-minigame-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs')];
  const hashes = tools.map((file) => sha(readFileSync(file)));
  const native = readReviewedRop2Native(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32')));
  const tables = readNativeInputTables(native);
  const load = (path) => import(pathToFileURL(resolve(root, path)).href);
  const [rules, latch, shell, hostState, minigames, frameLoop, inputRouter] = await Promise.all([
    'src/packs/rop2/application/minigames/index.js',
    'src/packs/rop2/presentation/ui/key-latch.js',
    'src/runtime/shell.js',
    'src/packs/rop2/adapters/state.js',
    'src/packs/rop2/adapters/minigames.js',
    'src/packs/rop2/adapters/frame-loop.js',
    'src/packs/rop2/adapters/input-router.js',
  ].map(load));
  const hostModules = { latch, shell, hostState, minigames, frameLoop, inputRouter };
  const host = extractInputHost([
    'src/packs/rop2/adapters/state.js',
    'src/packs/rop2/adapters/frame-loop.js',
    'src/packs/rop2/adapters/minigames.js',
    'src/packs/rop2/adapters/input-router.js',
    'src/runtime/shell.js',
  ].map((path) => readFileSync(resolve(root, path), 'utf8')));
  const checks = [], contexts = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (input, expected, actual, equal = JSON.stringify(expected) === JSON.stringify(actual)) => {
      row.cases += 1;
      if (equal) return;
      row.mismatches += 1;
      if (row.samples.length < 12) row.samples.push({ input, expected, actual });
    };
  };
  for (let slot = 0; slot < 10; slot += 1) {
    for (let cursor = 0; cursor < (slot < 2 ? 4 : slot === 7 ? 16 : 1); cursor += 1) contexts.push({ slot, popup: 'play', cursor: slot < 2 || slot === 7 ? cursor : null });
    for (const popup of ['intro', 'success', 'failure']) contexts.push({ slot, popup, cursor: slot < 2 || slot === 7 ? 0 : null });
  }
  const screen = check('all-slot-touch-logical-grid', '61 seeded slot/popup/cursor contexts x all 240x400 integer logical points; empty native key latch; emitted effective key and selected cursor only');
  const outer = check('one-pixel-outer-ring', '61 contexts x 1284 points immediately outside logical screen; direct helper inputs only, NOT MainFrame touch delivery');
  for (const context of contexts) {
    const s = makeState(rules, context.slot, context.popup, context.cursor);
    for (let y = -1; y <= 400; y += 1) for (let x = -1; x <= 240; x += 1) {
      const expected = nativeTouch(context, x, y, tables), port = rules.applyPointer(s, x, y);
      const actual = { key: port.key, cursor: port.state.cursor ?? null };
      const emit = x >= 0 && x < 240 && y >= 0 && y < 400 ? screen : outer;
      emit({ ...context, x, y }, expected, actual, expected.key === actual.key && expected.cursor === actual.cursor);
    }
  }
  const delivery = check('actual-pointer-wrapper-boundaries', '61 contexts x per-slot zone edges/neighbours/centres at identity CSS geometry; actual busy/primary/coordinate/router/registry chain; compare pre-reducer key/cursor only');
  const live = inputHostHarness(host, rules, hostModules);
  for (const context of contexts) for (const [x, y] of boundaryPoints(context.slot, tables)) {
    live.reset(makeState(rules, context.slot, context.popup, context.cursor));
    // The press stores the point (MainFrame_setTouchPoint @0x5be18); the
    // NEXT frame's MiniGame_Process @0x68604 walks it (checkTouchPoint).
    live.pointerNow(x, y); await live.flush(); live.frame();
    // Clamp is web-host adapter policy under test here, not a new claim about
    // Android's upstream transform. Native comparison uses the mapped point.
    const expected = nativeTouch(context, Math.min(239, Math.max(0, x)), Math.min(399, Math.max(0, y)), tables);
    const expectedDelivery = expected.key === null ? [] : [expected];
    delivery({ ...context, x, y }, { walk: expected, delivered: expectedDelivery }, { walk: live.walks[0] ?? null, delivered: [...live.delivered] });
    assert.equal(live.walks.length, 1, 'Exactly one pointer walk through actual wrapper');
  }
  const gating = check('actual-pointer-busy-primary-controls', 'Web-wrapper positive controls, not native motion-event timing equivalence');
  for (const button of [1, 2]) {
    live.reset(makeState(rules, 2)); live.pointerNow(96, 187, button); await live.flush(); live.frame();
    gating({ button }, { walks: 0, delivered: 0 }, { walks: live.walks.length, delivered: live.delivered.length });
  }
  live.reset(makeState(rules, 2)); live.pointerNow(96, 187); live.pointerNow(121, 187); await live.flush(); live.frame();
  gating({ same_stack_two_pointers: true }, [49], live.delivered.map((e) => e.key));
  live.pointerNow(121, 187); await live.flush(); live.frame();
  gating({ after_microtask_pointer: true }, [49, 50], live.delivered.map((e) => e.key));

  const singles = check('actual-keydown-single-digit-controls', 'Digi slots2/3 x9 digits then one controlled frame; compare count/digits to independent original key handler');
  const pairs = check('actual-keydown-two-before-frame', 'Digi slots2/3 x81 digit pairs, no keyup or frame between keydowns, then one controlled frame');
  const triples = check('actual-keydown-three-before-frame', 'Digi slots2/3 x729 digit triples before one controlled frame; no native wall-clock frequency claim');
  const separated = check('actual-keydown-frame-separated-controls', 'Digi slots2/3 x81 digit pairs, one processing frame after EACH keydown');
  const traces = [];
  const compareTimeline = (slot, events, emit) => {
    live.reset(makeState(rules, slot));
    const portTrace = [];
    for (const event of events) {
      if (event.type === 'frame') live.frame(); else live.key(event.key);
      portTrace.push({ event, count: live.state().count, digits: [...live.state().digits] });
    }
    const expected = nativeDigiTimeline(events);
    emit({ slot, events }, { count: expected.count, digits: expected.digits }, { count: live.state().count, digits: [...live.state().digits] });
    if (events.length === 3 && events[0].key === '9' && events[1].key === '6') traces.push({ slot, native: expected.trace, port: portTrace });
  };
  const down = (key) => ({ type: 'down', key }), frame = { type: 'frame' };
  for (const slot of [2, 3]) for (const a of KEYS) {
    compareTimeline(slot, [down(a), frame], singles);
    for (const b of KEYS) {
      compareTimeline(slot, [down(a), down(b), frame], pairs);
      compareTimeline(slot, [down(a), frame, down(b), frame], separated);
      for (const c of KEYS) compareTimeline(slot, [down(a), down(b), down(c), frame], triples);
    }
  }
  const after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = JSON.stringify(hashes) === JSON.stringify(tools.map((file) => sha(readFileSync(file))));
  const certified = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged);
  return {
    schema_version: 1, pack: 2, audit_kind: 'native-derived-touch-grid-and-actual-input-delivery',
    status: !certified ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, native_sha256: native.sha256,
    native_input_tables: tables, tools_unchanged: toolsUnchanged, tool_sha256: Object.fromEntries(tools.map((file, i) => [file, hashes[i]])),
    extracted_host_lf_sha256: host.hashes, contexts,
    cases: checks.reduce((n, row) => n + row.cases, 0), mismatches: checks.reduce((n, row) => n + row.mismatches, 0),
    checks, keyboard_traces: traces, duration_ms: Math.round(performance.now() - started),
    not_checked: [
      'Original CPU/device/browser, real event/frame cadence, native upstream Android key/touch coordinate dispatch, CSS hit-testing',
      'Touch grid assumes origin120,200/LCD240x400/empty key latch; outer ring is helper-only, negative x is not a delivered native touch claim',
      'Popup/result states and Ana/Puzzle cursors are seeded; no full-game reachability or arbitrary-state certificate, slot0 launch remains unproven',
      'Pointer tests measure key/cursor before reducer; family rules, touch/key competition, pointermove/up and held/multi-pointer behavior are not certified',
      'Digi keyboard burst test has no keyup between digit keydowns; no physical/mobile input-rate claim, no web keyup-path audit',
      'Post-result teardown and full host boot/route/render/audio/asset equivalence are outside the stubbed mounted-input harness',
    ],
  };
}

async function main() {
  let root = process.cwd(), output;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-input-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++];
    if (option === '--root') root = resolve(args[i]); else output = resolve(args[i]);
  }
  const result = await runInputAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json);
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.stack); process.exitCode = 2; });
