#!/usr/bin/env node

// Personally reviewed original ARM clock/phase reference vs actual reducers and
// extracted host callbacks. No original CPU, browser, or full-route execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { parse } from 'espree';
import { readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const OTHER_SLICE = /^(rop3[A-Z]\w*(Slice|Dispatch|Handoff|Overlays|Overlay|Journal)|paintRoP3\w*Overlay\w*)$/
const sha = (b) => createHash('sha256').update(b).digest('hex');
const KEY_DOMAIN = [...Array.from({ length: 272 }, (_, i) => i - 16), -9999, -2147483648, 2147483647];
// Port adapter (2026-10-01 native-parity port): gState[+1] is `decay`, the
// Release hold is _lMouseCTime≠0 (`mouseCTime`); the reference model keeps its
// own decayClock/held vocabulary.
const norm = (s) => ({ ...s, decayClock: s.decayClock ?? s.decay, held: s.held ?? !!s.mouseCTime });
const toPort = (base, { gauge, decayClock, held }) => ({ ...base, gauge, decay: decayClock, mouseCTime: held ? 1 : 0 });
const core = (s) => ({ gauge: s.gauge, decayClock: s.decayClock ?? s.decay, popup: s.popup });
const visible = (s) => ({ gauge: s.gauge, popup: s.popup });

export function readGaugeContract(bytes) {
  const native = readReviewedRop3Native(bytes);
  const pins = [
    [0x7e1d4, 0xe3a00d7d], [0x7e1e8, 0xe3a01008], [0x7e550, 0xe3a00c27], [0x7e554, 0xe2800010],
    [0x7e568, 0xe3a00c27], [0x7e56c, 0xe2800010], [0x7e57c, 0xe5c36003], [0x7e584, 0xe3a00d7d],
    [0x7e594, 0xe3a02004], [0x7e598, 0xe5c32003], [0x7b6a8, 0xe5c32000], [0x7b6b8, 0x412fff1e],
    [0x7b6c0, 0xd12fff1e], [0x7b6cc, 0xeaffff08], [0x7bc54, 0xe2433001], [0x7bc68, 0xe3a03008],
    [0x7bc70, 0xe3e00002], [0x7b710, 0x0a00014d], [0x7c14c, 0x0a000002], [0x7c150, 0xebfffed1],
    [0x7c178, 0xe3a00003], [0x7c188, 0xeafffff0], [0x7c1b4, 0xebfffeb8], [0x7c1b8, 0xebfffd46],
    [0x7c0ac, 0xe1900001], [0x7c0b0, 0x0a000001], [0x7c100, 0xe1cd25f0],
    [0x938f0, 0xea001ba5], [0x9a798, 0xebfe1a67], [0x9a7a4, 0xe3a01ffa], [0x9a7ac, 0xe0e32091],
    [0x2113c, 0xe28fc600], [0x21140, 0xe28cca85], [0x21144, 0xe5bcf8ec],
  ];
  for (const [address, word] of pins) assert.equal(native.read(address, 4).readUInt32LE(), word, `Reviewed gauge/clock instruction @${address.toString(16)}`);
  const immediate = (address) => {
    const word = native.read(address, 4).readUInt32LE(), r = ((word >>> 8) & 15) * 2, b = word & 255;
    return (b >>> r | b << ((32 - r) & 31)) >>> 0;
  };
  // PLT @2113c uses PC21144 +85000 +8ec = a6a30. Resolve its
  // R_ARM_JUMP_SLOT, rather than guessing that an imported clock is wall time.
  const sections = Array.from({ length: bytes.readUInt16LE(48) }, (_, i) => {
    const p = bytes.readUInt32LE(32) + i * bytes.readUInt16LE(46);
    return { type: bytes.readUInt32LE(p + 4), offset: bytes.readUInt32LE(p + 16), size: bytes.readUInt32LE(p + 20), link: bytes.readUInt32LE(p + 24), stride: bytes.readUInt32LE(p + 36) };
  });
  const imports = [];
  for (const section of sections.filter((s) => s.type === 9)) for (let p = section.offset; p < section.offset + section.size; p += section.stride) {
    if (bytes.readUInt32LE(p) !== 0xa6a30) continue;
    const info = bytes.readUInt32LE(p + 4), symbols = sections[section.link], strings = sections[symbols.link];
    const name = strings.offset + bytes.readUInt32LE(symbols.offset + (info >>> 8) * symbols.stride);
    imports.push({ type: info & 255, name: bytes.toString('ascii', name, bytes.indexOf(0, name)) });
  }
  assert.deepEqual(imports, [{ type: 22, name: 'ftime' }]);
  return { native, clock: 'ftime seconds *1000 + millitm via MC_knlCurrentTime', slots: {
    6: { durationMs: immediate(0x7e568) + immediate(0x7e56c), step: 6 },
    7: { durationMs: immediate(0x7e584), step: immediate(0x7e594) },
    8: { durationMs: immediate(0x7e550) + immediate(0x7e554), step: immediate(0x7c178) },
    9: { durationMs: immediate(0x7e1d4), step: immediate(0x7c178) },
  }, decayReset: immediate(0x7bc68) };
}

function validate(state) {
  if (![6, 7, 8, 9].includes(state.slot) || !Number.isInteger(state.gauge) || state.gauge < 0 || state.gauge > 100
    || !Number.isInteger(state.decayClock) || state.decayClock < 0 || state.decayClock > 8
    || typeof state.held !== 'boolean' || state.popup !== 'play') throw new RangeError('Unreviewed gauge state (play entry only)');
}
function addGauge(s, delta) {
  const value = ((s.gauge + delta) << 24) >> 24;
  s.gauge = Math.max(0, Math.min(100, value));
  if (value > 100) s.popup = 'success'; // EXACTLY100 returns without judging
}
export function nativePressKey(state, key, contract) {
  state = norm(state); validate(state);
  if (state.slot > 7 || !Number.isInteger(key)) throw new RangeError('Reviewed Press integer-key domain only');
  const s = { ...state };
  if (s.popup === 'play' && [-5, 53].includes(key)) addGauge(s, contract.slots[s.slot].step);
  return s;
}
export function nativeGaugeFrame(state, remainingMs) {
  state = norm(state); validate(state);
  if (!Number.isSafeInteger(remainingMs) || Math.abs(remainingMs) > 10000) throw new RangeError('Reviewed remaining milliseconds');
  const s = { ...state };
  if (s.slot >= 8 && s.held) addGauge(s, 3); // Release_Render BEFORE drawTimer
  if (remainingMs <= 0) s.popup = s.gauge === 100 ? 'success' : 'failure';
  // Shared draw tests popup AGAIN after gain and drawTimer. A newly opened
  // result popup must prevent the same frame's decay, not merely future frames.
  if (s.popup === 'play') {
    s.decayClock -= 1;
    if (s.decayClock < 0) { s.decayClock = 8; addGauge(s, -3); }
  }
  return s;
}

export function findReleaseFinish(contract, slot = 8) {
  if (![8, 9].includes(slot)) throw new RangeError('Release slot');
  const initial = { slot, gauge: 0, decayClock: 8, held: false, popup: 'play' };
  const queue = [{ state: initial, actions: [] }], seen = new Set();
  for (let at = 0; at < queue.length; at += 1) {
    const { state, actions } = queue[at];
    for (const held of [false, true]) {
      const nextActions = [...actions, held], remaining = contract.slots[slot].durationMs - 50 * nextActions.length;
      if (remaining <= 0) continue;
      const before = { ...state, held }, next = nativeGaugeFrame(before, remaining);
      if (held && before.gauge + 3 > 100 && before.decayClock === 0) return { actions: nextActions, before, after: next, remainingMs: remaining };
      if (next.popup !== 'play') continue;
      const key = `${next.gauge}:${next.decayClock}:${+held}`;
      if (!seen.has(key)) { seen.add(key); queue.push({ state: next, actions: nextActions }); }
    }
    if (queue.length > 2000) throw new Error('Gauge reachability did not close');
  }
  throw new Error('No reviewed live Release finish path');
}

export function extractGaugeHost(source) {
  const names = new Set(['rop3MiniStep', 'rop3MiniTextFn', 'rop3MiniRoomEnv', 'rop3MiniKeyForEvent', 'rop3GameSlice', 'rop3Pump', 'rop3PaintFrame', 'paintRoP3MiniFrame', 'hostKeyDeliveryAllowed', 'rop3InputLive']);
  const found = new Map();
  const add = (name, text) => { if (found.has(name)) throw new Error(`Duplicate host seam ${name}`); found.set(name, text); };
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) add(node.id.name, source.slice(...node.range));
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3InputLive') {
      add(node.id.name, `const rop3InputLive = ${source.slice(...node.init.range)};`);
    }
    if (node.type === 'CallExpression' && node.callee?.object?.name === 'document' && node.callee?.property?.name === 'addEventListener'
      && ['keydown', 'keyup'].includes(node.arguments[0]?.value)) {
      const callback = node.arguments[1], text = callback?.range && source.slice(...callback.range);
      if (text?.includes('rop3MiniKeyForEvent(event)')) add(`actual_${node.arguments[0].value}`, `const actual_${node.arguments[0].value} = ${text};`);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) { for (const child of value) if (child?.type) visit(child); }
      else if (value?.type) visit(value);
    }
  };
  visit(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  for (const name of [...names, 'actual_keydown', 'actual_keyup']) if (!found.has(name)) throw new Error(`Missing host seam ${name}`);
  return { source: [...found.values()].join('\n'), hashes: Object.fromEntries([...found].map(([name, text]) => [name, sha(text.replace(/\r\n/g, '\n'))])) };
}

export function createRop3MiniHost(host, rules, painter, artContract) {
  const noop = () => {}, canvas = { width: 240, height: 400, dataset: {} }, calls = [], imageCalls = [];
  let lastPlan = null;
  const surface = { status: () => ({ mounted: false, popup: false }) };
  const art = { images: Object.fromEntries(Object.entries(artContract.ART_CHILD_SIZES).map(([name, sizes]) => [name, sizes.map(([width, height], child) => ({ width, height, record: name, child }))])),
    sprites: { 's/SPR_MINI_06_1': { actions: [] } }, spriteImages: { 's/SPR_MINI_06_1': [] }, texts: { 't/T_MINI': Array(70).fill(''), 't/T_TOUCH_MINI': Array(70).fill('') } };
  const context = { canvas, save: noop, restore: noop, beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop,
    drawImage(image, ...args) { imageCalls.push({ src: image.record, child: image.child, args }); },
    fillRect(x, y, w, h) { calls.push({ x, y, w, h, color: this.fillStyle }); } };
  const bindings = { rop3Mini: null, rop3MiniTexts: null, canvas, renderer: { ctx: context }, stepRoP3MiniGame: rules.stepMiniGame, rop3MiniKeyPressed: rules.miniKeyPressed, rop3MiniKeyReleased: rules.miniKeyReleased, rop3MiniTouch: rules.miniTouch, rop3MiniFrame: rules.miniFrame, rop3MiniTimerRemaining: rules.timerRemaining, rop3WorldNav: null, 
    ROP3_MG_KEY: rules.KEY, ROP3_MG_POPUP: rules.POPUP, gate: { isCurrent: () => true }, token: 1,
    isEditableKeyTarget: () => false, rop3GameStarted: true, rop3SliceBusy: false, rop3AppHidden: false, document: { hidden: false },
    rop3PumpLastTs: 100, rop3PumpCarry: 0, rop3FramePeriodMs: 50, rop3PumpDrainWaits: false, requestAnimationFrame: noop,
    rop3: { session: { mapId: 0, snapshot: () => ({ wait: 'minigame' }), _hostPumpDeadline: 110 } },
    rop3Session: { minigameAdvanceClock: noop, minigameBankClock: noop }, rop3Shell: { menu: null, leaf: null },
    rop3Host: { audio: { handle: noop }, menu: surface, saves: {}, gameover: surface, credits: surface },
    syncRoP3SelectMount: noop, drainRoP3Audio: noop, rop3PlaytimeSlice: noop, rop3ConsumeMainMenuHandoff: noop, rop3PendingMainMenuHandoff: null, rop3PublishWorld3Dispatch: noop, rop3MissionPopSlice: noop, rop3GameMenuSlice: noop, rop3FinishWorldDispatchJournal: noop,
    publishRoP3MiniState: noop, publishRoP3VmState: noop,
    // keyup also releases the notebook hold-repeat (KeywordMenu_KeyReleased @0x6b7ec /
    // TimeLine_KeyReleased @0x53f2c) before the minigame arm; no notebook leaf is
    // open under a minigame, so it is an inert seam outside this audit.
    rop3NbKeyRelease: noop,
    resolveRoP3Minigame: () => { throw new Error('Full VM return not in this host audit'); },
    describeRoP3MinigameDraw: (...args) => { lastPlan = painter.describeRoP3MinigameDraw(...args); return lastPlan; },
    validateRoP3MinigameArt: painter.validateRoP3MinigameArt,
    paintRoP3Minigame: painter.paintRoP3Minigame,
  };
  const actual = vm.runInNewContext(`${host.source}\n({ key:actual_keydown, up:actual_keyup, pump:rop3Pump, paint:paintRoP3MiniFrame, state:()=>rop3Mini.state,
    reset:(s,a,e)=>{rop3Mini={state:s,slot:s.slot,art:a,env:e,clockMs:0,sfxSent:false};rop3PumpLastTs=100;rop3PumpCarry=0;rop3.session._hostPumpDeadline=110;} })`,
  // Other surfaces' per-slice owners inside rop3GameSlice (menu/save/world
  // slices other pack-3 owners add) are outside this audit: inert no-ops.
  new Proxy(bindings, { has: (t, k) => k in t || OTHER_SLICE.test(String(k)), get: (t, k) => (k in t ? t[k] : (OTHER_SLICE.test(String(k)) ? noop : globalThis[k])) }));
  const check = () => { assert.equal(canvas.dataset.rop3HostError, undefined); assert.equal(canvas.dataset.rop3MiniError, undefined); };
  return {
    start(slot, { ctx = {}, closeIntro = true, env = {}, images = {} } = {}) {
      canvas.dataset = {}; calls.length = 0; imageCalls.length = 0; lastPlan = null;
      actual.reset(rules.createMiniGame(slot, { nowMs: 0, ...(Number.isInteger(env.backImgIdx) ? { backImgIdx: env.backImgIdx } : {}), ...ctx }), { ...art, images: { ...art.images, ...images } }, { ...env });
      if (closeIntro && actual.state().popup === rules.POPUP.INTRO) this.key('Enter');
    },
    key(key, up = false) { (up ? actual.up : actual.key)({ key, target: null, preventDefault: noop, stopPropagation: noop }); check(); },
    inputState({ hidden = false, paused = false } = {}) {
      bindings.document.hidden = hidden; bindings.rop3AppHidden = paused;
    },
    async pump(ts) { calls.length = 0; imageCalls.length = 0; actual.pump(ts); await Promise.resolve(); check(); assert.equal(canvas.dataset.rop3MiniArt, 'painted'); return actual.state(); },
    paint() { calls.length = 0; imageCalls.length = 0; actual.paint(); check(); assert.equal(canvas.dataset.rop3MiniArt, 'painted'); return lastPlan; },
    plan: () => lastPlan, fills: () => calls.slice(), images: () => imageCalls.slice(),
    state: actual.state, bars: () => calls.filter((call) => ['#66605b', '#c6c0b6'].includes(call.color) || (call.y === 187 && call.h === 14 && call.x >= 42)), // DM_FillRectBlendingRGB gauge pair (no-pixel fallback paints the 565-quantised colour)
  };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
export async function runGaugeClockAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM modules are cached');
  ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), resolve(HERE, 'rop3-minigame-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs')];
  const hashes = files.map((file) => sha(readFileSync(file)));
  const contract = readGaugeContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const load = (file) => import(pathToFileURL(resolve(root, file)).href);
  const [rules, painter, artContract] = await Promise.all([load('src/packs/rop3/core/minigames/index.js'), load('src/packs/rop3/render/minigame.js'), load('src/packs/rop3/core/minigames/contract.js')]);
  const host = extractGaugeHost(readFileSync(resolve(root, 'src/packs/rop3/index.js'), 'utf8')), live = createRop3MiniHost(host, rules, painter, artContract);
  const open = (slot) => rules.stepMiniGame(rules.createMiniGame(slot, { nowMs: 0 }), -5).state;
  const checks = [], traces = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, fields: {}, samples: [] }; checks.push(row);
    return (input, expected, actual) => {
      row.cases += 1;
      if (JSON.stringify(expected) === JSON.stringify(actual)) return;
      row.mismatches += 1;
      for (const key of Object.keys(expected)) if (JSON.stringify(expected[key]) !== JSON.stringify(actual[key])) row.fields[key] = (row.fields[key] ?? 0) + 1;
      if (row.samples.length < 8) row.samples.push({ input, expected, actual });
    };
  };
  // Release slots 8/9 keep ctx step 0: their gain is the Release_Render
  // immediate (@0x7c178) applied per held frame, so it is measured from one
  // held PLAY frame of the actual reducer, not read from a stored byte.
  const releaseGain = (s) => { const t = { ...rules.cloneMiniState(s), popup: 'play', mouseCTime: 1 };
    return rules.miniFrame(t, s.nowMs ?? 0, () => '').state.gauge - s.gauge; };
  const init = check('gauge-initialization', 'Slots6..9 duration, step, gauge, decay and paused intro from original MOV/ADD and stores');
  for (const slot of [6, 7, 8, 9]) {
    const s = rules.createMiniGame(slot);
    init({ slot }, { gauge: 0, decayClock: 8, popup: 'intro', durationMs: contract.slots[slot].durationMs, step: contract.slots[slot].step, paused: true },
      { ...core(s), durationMs: s.timer.durationMs, step: [8, 9].includes(slot) ? releaseGain(s) : s.step, paused: s.timer.paused });
  }
  const keys = check('press-key-gain', 'Slots6/7 x gauge0..100 x275 integer keys; controlled play state, no frame/render or browser-repeat claim');
  for (const slot of [6, 7]) for (let gauge = 0; gauge <= 100; gauge += 1) for (const key of KEY_DOMAIN) {
    const s = { ...open(slot), gauge };
    keys({ slot, gauge, key }, core(nativePressKey(s, key, contract)), core(rules.stepMiniGame(s, key).state));
  }
  const timer = check('millisecond-expiry', 'Every integer elapsed ms0..duration+1, slots6..9; gauge0, decay8, no hold; compare popup only');
  for (const slot of [6, 7, 8, 9]) for (let nowMs = 0; nowMs <= contract.slots[slot].durationMs + 1; nowMs += 1) {
    const s = open(slot), expected = nativeGaugeFrame(s, contract.slots[slot].durationMs - nowMs);
    timer({ slot, nowMs }, { popup: expected.popup }, { popup: rules.stepMiniGame(s, { nowMs, frames: 1 }).state.popup });
  }
  const phases = check('gauge-frame-phase', '6 slot/hold contexts x101 gauges x9 decay states x6 remaining-ms points; gauge/popup only, clock-only differences excluded; seeded states, not 32724 reachable routes');
  const internal = { decay_clock_differences: 0, clock_only_differences: 0 };
  for (const slot of [6, 7, 8, 9]) for (const held of slot < 8 ? [false] : [false, true]) for (let gauge = 0; gauge <= 100; gauge += 1) for (let decayClock = 0; decayClock <= 8; decayClock += 1) {
    for (const remainingMs of [-1, 0, 1, 999, 1000, contract.slots[slot].durationMs]) {
      const s = toPort(open(slot), { gauge, decayClock, held }), nowMs = contract.slots[slot].durationMs - remainingMs;
      const expected = nativeGaugeFrame(s, remainingMs), actual = rules.stepMiniGame(s, { nowMs, frames: 1 }).state;
      if (expected.decayClock !== actual.decayClock) {
        internal.decay_clock_differences += 1;
        if (expected.gauge === actual.gauge && expected.popup === actual.popup) internal.clock_only_differences += 1;
      }
      phases({ slot, gauge, decayClock, held, remainingMs }, visible(expected), visible(actual));
    }
  }
  const pacing = check('actual-host-clock', 'Actual keydown+50ms-slice+pump+paint, foreground callback periods50/100/250ms x4 slots; no browser scheduler or device run');
  for (const slot of [6, 7, 8, 9]) for (const periodMs of [50, 100, 250]) {
    live.start(slot); const durationMs = contract.slots[slot].durationMs;
    let state = { slot, gauge: 0, decayClock: 8, popup: 'play', held: false };
    // Press 6/7 run PopKeyProc inside MiniGame_KeyPressed (TimerPause(0) at the
    // key); Release 8/9 latch the OK and close the intro in the NEXT frame's
    // KeyProc @0x7d774, so their MC_knlCurrentTime start is that frame's time.
    const startLagMs = [8, 9].includes(slot) ? periodMs : 0;
    for (let elapsedMs = periodMs; elapsedMs <= durationMs + startLagMs; elapsedMs += periodMs) {
      state = nativeGaugeFrame(state, durationMs - (elapsedMs - startLagMs)); await live.pump(100 + elapsedMs);
    }
    const actual = live.state(), expectedTime = { popup: state.popup, remainingMs: 0 };
    const actualTime = { popup: actual.popup, remainingMs: Math.max(0, rules.timerRemaining(actual)) };
    pacing({ slot, periodMs, foregroundElapsedMs: durationMs }, expectedTime, actualTime);
    traces.push({ kind: 'clock', slot, periodMs, foregroundElapsedMs: durationMs, webClockMs: actual.nowMs,
      expected: expectedTime, actual: actualTime, nativeCore: core(state), webCore: core(actual), painterBars: live.bars() });
  }
  const finish = check('actual-host-release-finish', 'BFS-derived ordinary OK down/up, one event per50ms frame, slots8/9; starts fresh via actual intro key and host pump');
  for (const slot of [8, 9]) {
    const route = findReleaseFinish(contract, slot); live.start(slot);
    let state = { slot, gauge: 0, decayClock: 8, popup: 'play', held: false }, wasHeld = false;
    const frames = [];
    for (const [i, held] of route.actions.entries()) {
      if (held !== wasHeld) live.key('Enter', !held);
      wasHeld = held;
      state = nativeGaugeFrame({ ...state, held }, contract.slots[slot].durationMs - 50 * (i + 1));
      const actual = await live.pump(100 + 50 * (i + 1));
      frames.push({ frame: i + 1, held, expected: core(state), actual: core(actual) });
    }
    finish({ slot, frames: frames.length }, visible(state), visible(live.state()));
    traces.push({ kind: 'release-finish', slot, actions: route.actions, beforeFinalFrame: route.before,
      remainingMs: route.remainingMs, frames, painterBars: live.bars() });
  }
  const after = measureSource ? fingerprint(root) : null;
  const unchanged = JSON.stringify(hashes) === JSON.stringify(files.map((file) => sha(readFileSync(file))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'gauge-frame-order-and-actual-host-clock',
    status: !sealed ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: contract.native.sha256, native_clock: contract.clock,
    tool_sha256: Object.fromEntries(files.map((file, i) => [file, hashes[i]])), tools_unchanged: unchanged, host_sha256: host.hashes,
    cases: checks.reduce((n, row) => n + row.cases, 0), mismatches: checks.reduce((n, row) => n + row.mismatches, 0), checks, phase_internal_diagnostics: internal, host_traces: traces,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/device, browser RAF delivery, pixels/font/audio, complete room-to-ending paths or VM return',
      'Native reference manually follows original ARM; controlled clock reads, monotonic nonnegative elapsed and small safe integer domain',
      'Seeded phase states are not all normally reachable; expiry+decay overlap is not reached by a fresh exact50ms slot7 timeout',
      'Native sprite return-frame, flash/HSB paint, popup animation, Release non-OK keyup, hidden/visible lifecycle and other families',
      'Host dimensions-only art and empty sprite actions validate callback/painter flow, not original artwork',
    ] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-gauge-clock-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++], value = resolve(args[i]); if (option === '--root') root = value; else output = value;
  }
  const result = await runGaugeClockAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' }); process.stdout.write(json); process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.stack); process.exitCode = 2; });
