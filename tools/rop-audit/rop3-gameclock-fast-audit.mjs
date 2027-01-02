#!/usr/bin/env node

// Main-reviewed timer control flow. Native elapsed time is an explicit input,
// NOT an emulation of the device clock, renderer, interpreter or scheduling.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { dimensionRenderer, readReturnRecord } from './rop3-return-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const CLOCK_RECORDS = Object.freeze([
  { scene: 22, file: '0735-6c7ac06b.bin', size: 5130, sha256: 'cb35ba268f9d05ead98df4fdffefc3ab9252bf651cea23137c1523d49fcc5e07' },
  { scene: 23, file: '0737-6c7ac06c.bin', size: 4230, sha256: 'e75d1a1d54540b7229ef8ec2b30cb5f5dfa54d1101ea218b995850165dd3e0c0' },
  { scene: 74, file: '0788-6c7ac112.bin', size: 7749, sha256: '1b6402cc6e30394b43510e20abecf1df1af3dba6affe58d561bcd7c84813fcc7' },
]);

export function readGameClockContract(bytes) {
  const native = readReviewedRop3Native(bytes), word = (at) => native.read(at, 4).readUInt32LE();
  const branch = (at, target, condition) => {
    const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
    if (condition !== undefined) assert.equal(w >>> 28, condition);
  };
  for (const [at, target, condition] of [
    [0x51330, 0x513ec, 1], [0x51348, 0x51c34, 0], [0x5138c, 0x4be10], [0x51394, 0x513d8, 0],
    [0x513a8, 0x51cb4, 13], [0x513d4, 0x51cb4, 9], [0x51c64, 0x51ce0], [0x51ce8, 0x502e8],
    [0x502a0, 0x50224], [0x502f8, 0x50294], [0x50308, 0x4be10], [0x45b9c, 0x45c70, 13], [0x45c74, 0x50294],
    [0x4b0f8, 0x51d2c], [0x51d6c, 0x51d74, 11], [0x51d84, 0x51dec, 0], [0x51db0, 0x4be10],
    [0x51db8, 0x51dd4, 0], [0x51df0, 0x502e8], [0x4be2c, 0x4bc80], [0x4be3c, 0x4bed4],
    [0x7d08c, 0x500dc], [0x7d094, 0x4fde4], [0x7dfd4, 0x50064], [0x7dfe4, 0x500dc],
    [0x7dff4, 0x5129c], [0x7e054, 0x4fde4], [0x7d578, 0x4fde4], [0x7d580, 0x500dc],
    [0x4ff84, 0x4fde4], [0x4ffa4, 0x4fed4], [0x4fee4, 0x4fefc, 0], [0x51e30, 0x5129c],
  ]) branch(at, target, condition);
  for (const [at, value] of [[0x5132c, 0xe35b0000], [0x502c0, 0xe3e03000], [0x502c4, 0xe5c13000],
    [0x502c8, 0xe1c230b0], [0x502ec, 0xe3a0002c], [0x50300, 0xe3a01003], [0x7dfe8, 0xe3a00001], [0x4ffa0, 0xe3a00000]]) {
    assert.equal(word(at), value, `Reviewed clock instruction @${at.toString(16)}`);
  }
  // Entry/alarm and expiry tails only. The intervening digit painting is NOT an oracle here.
  const spans = [[0x5129c, 404], [0x51c34, 248], [0x51d2c, 212], [0x50224, 40], [0x50294, 84],
    [0x502e8, 36], [0x45b7c, 252], [0x4b0ac, 84], [0x4be10, 84], [0x7d068, 136],
    [0x7dfc8, 52], [0x7e044, 24], [0x7d538, 156], [0x4fed4, 56], [0x4ff78, 116], [0x4bc80, 192], [0x51e00, 52]];
  return { native, eventBit: word(0x502ec) & 255, expiryEvent: word(0x50300) & 255,
    reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export function clockState({ chapter = 0, r = 0, chapterElapsed = 0, rElapsed = 0, alarm = -1, event = -1 } = {}) {
  return { chapter: { limit: chapter, elapsed: chapterElapsed }, r: { limit: r, elapsed: rElapsed, loaded: r !== 0 },
    rOn: r !== 0, alarm, event, timeout: false, calls: [] };
}
function validState(g) {
  for (const value of [g.chapter.limit, g.chapter.elapsed, g.r.limit, g.r.elapsed]) {
    assert.ok(Number.isSafeInteger(value) && Math.abs(value) <= 0x7fffffff, 'Reviewed clock domain is bounded signed32 milliseconds');
  }
  assert.ok(Number.isInteger(g.alarm) && g.alarm >= -32768 && g.alarm <= 32767);
  assert.ok(Number.isInteger(g.event) && g.event >= -1 && g.event <= 255);
  assert.ok(g.alarm === -1 || g.event >= 0, 'An armed native alarm has a u8 event, not the disarmed sentinel');
}
function dispatch(g, callback, event) {
  g.calls.push([255, event]); const hit = callback(g, event); assert.equal(typeof hit, 'boolean'); return hit;
}
export function nativeChapterOff(g) { g.chapter.limit = 0; g.chapter.elapsed = 0; g.alarm = -1; g.event = -1; }
// RTimerOff(0) -> RTimerInit(0): loaded/selector off, but limit/accum remain.
// The rank field write is outside this clock poll projection.
export function nativeROffNoScore(g) { g.rOn = false; g.r.loaded = false; }
function nativeExpiry(g, callback) { g.timeout = true; nativeChapterOff(g); dispatch(g, callback, 3); }

export function nativeClockPoll(g, { mode = 0, callback = () => false } = {}) {
  validState(g); assert.ok(mode === 0 || mode === 1);
  const t = g.rOn ? g.r : g.chapter;
  if ((g.rOn ? !g.r.loaded : t.limit === 0) || mode !== 0) return;
  const remaining = t.limit - t.elapsed;
  if (g.alarm !== -1) {
    if (remaining < g.alarm * 1000) {
      const hit = dispatch(g, callback, g.event);
      // Native re-reads the alarm AFTER the handler. A dispatch miss keeps it.
      if (hit && (g.alarm <= 0 || remaining <= g.alarm * 1000)) { g.alarm = -1; g.event = -1; }
    }
    return; // Never poll expiry in this invocation once the alarm branch was selected.
  }
  if (t.elapsed >= t.limit) nativeExpiry(g, callback);
}

export function nativeTimerDelta(raw, sign) {
  assert.ok(Number.isInteger(raw) && raw >= 0 && raw <= 65535 && Number.isInteger(sign) && sign >= 0 && sign <= 255);
  const low = (raw * (sign === 0 ? 255 : 1)) & 255; return low >= 128 ? low - 256 : low;
}
export function nativeTimePlus(g, raw, sign, callback = () => false) {
  validState(g); g.chapter.limit += nativeTimerDelta(raw, sign) * 1000;
  validState(g);
  if (g.chapter.limit >= 0) return; // zero is NOT the negative-limit branch
  if (g.alarm === -1) { nativeExpiry(g, callback); return; }
  const hit = dispatch(g, callback, g.event);
  if (hit && g.alarm <= 0) { g.alarm = -1; g.event = -1; } // unlike drawTimer, no remaining comparison
}
export function clockView(g) {
  return { chapterLimit: g.chapter.limit, activeRLimit: g.rOn ? g.r.limit : 0, rOn: g.rOn, alarm: [g.alarm, g.event], timeout: g.timeout, calls: g.calls.map((c) => [...c]) };
}
export function runClockOp(s, opcode, operands) { return s.execute({ id: 0, pc: 0 }, { opcode, operands, offset: 0 }); }
export function createClockSession(Session, pack, config = {}) {
  const map = { id: 0, imageId: 0, doors: [], sprites: [], conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
    functions: { count: 0, chunks: [] }, strings: { entries: [] } };
  const s = new Session({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: pack, clearCount: 0 });
  s.enterMap(0);
  for (const [op, value] of [[31, config.chapter ?? 0], [33, config.r ?? 0]]) {
    if (value > 0) { assert.equal(value % 1000, 0); runClockOp(s, op, [value / 1000 & 255, value / 1000 >> 8, 0]); }
  }
  if (config.alarm !== undefined && config.alarm !== -1) runClockOp(s, 34, [config.alarm & 255, config.alarm >> 8 & 255, config.event ?? 7]);
  s.game.timer2.elapsedMs = config.chapterElapsed ?? 0; s.game.rTimer.elapsedMs = config.rElapsed ?? 0;
  return s;
}
function vmView(s, calls, getBit) {
  return clockView({ chapter: { limit: s.game.timer2.limitMs }, r: { limit: s.game.rTimer.limitMs }, rOn: s.game.rTimerOn,
    alarm: s.game.tickTimeS, event: s.game.tickEvtNum, timeout: Boolean(getBit(s.game, 44)), calls });
}
function accrue(g, delta) { for (const t of [g.chapter, g.r]) if (t.limit !== 0) t.elapsed += delta; }
function controlledCallback(kind) {
  return (g, event) => {
    if (event !== 7 || kind === 'miss') return false;
    if (kind.startsWith('rearm')) { g.alarm = Number(kind.slice(5)); g.event = 9; }
    return true;
  };
}
function installControlledDispatch(s, kind) {
  const calls = [], callback = controlledCallback(kind);
  s.dispatchEvent = (trigger, event) => {
    calls.push([trigger, event]); const pair = { alarm: s.game.tickTimeS, event: s.game.tickEvtNum };
    const hit = callback(pair, event); s.game.tickTimeS = pair.alarm; s.game.tickEvtNum = pair.event; return hit;
  };
  return calls;
}

export async function setupClockScene(boot, scene) {
  boot.enterScene(scene); const s = boot.session, inputs = [];
  for (let steps = 0; steps < 1000; steps += 1) {
    if (s.error) throw s.error;
    if (s.wait === null && s.funcQueue.length === 0) return { scene, steps, inputs };
    if (s.wait === 'dialogue' && !(Number.isInteger(s.dialogue?.dwell) && s.dialogue.dwell > 0)) { inputs.push({ type: 'dialogue-confirm', textId: s.dialogue?.textId }); s.advanceDialogue(); }
    else if (s.wait === 'popup') { inputs.push({ type: 'popup-confirm' }); s.dismissPopup(); }
    else { assert.ok(!['select', 'minigame', 'gameover', 'credits'].includes(s.wait), 'Unreviewed clock scene setup'); s.tick(50); }
  }
  throw new Error(`Scene${scene} did not reach room idle`);
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runGameClockAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-return-fast-audit.mjs', 'rop3-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((f) => resolve(HERE, f))];
  const hashes = files.map((p) => sha(readFileSync(p))), c = readGameClockContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const load = (p) => import(pathToFileURL(resolve(root, p)).href), read = (p) => JSON.parse(readFileSync(resolve(root, 'public/assets3', p)));
  const [{ RoP3GameSession: Session }, { ROP3_PACK: pack }, { getSwitchEventRop3: getBit }, { createRoP3Boot }, { decodeRoP3FunctionChunk: decode }] = await Promise.all([
    'src/packs/rop3/application/vm.js', 'src/game/registry.js', 'src/packs/rop3/domain/state.js', 'src/packs/rop3/adapters/boot.js', 'src/packs/rop3/domain/opcode.js'].map(load));
  const checks = [], witnesses = {}, check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (input, expected, actual, witness) => {
      if (witness) { assert.equal(witness in witnesses, false); witnesses[witness] = { input, expected, actual }; }
      row.cases += 1; if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      row.mismatches += 1; if (row.samples.length < 4) row.samples.push({ input, expected, actual });
    } };
  };
  const configs = [{ name: 'off' }, { name: 'chapter', chapter: 1000 }, { name: 'r', r: 2000 }, { name: 'both', chapter: 1000, r: 2000 }];
  const expiry = check('selected-clock-expiry', '64 controlled running-clock inputs, 1ms room poll; missed event handler, no story reachability claim');
  const elapsed = [0, 998, 999, 1000, 1998, 1999, 2000];
  for (const config of configs) for (const chapterElapsed of config.chapter ? elapsed : [0]) for (const rElapsed of config.r ? elapsed : [0]) {
    const input = { ...config, chapterElapsed, rElapsed }, g = clockState(input), s = createClockSession(Session, pack, input), calls = installControlledDispatch(s, 'miss');
    s.pauseRoP3Timers(false); accrue(g, 1); nativeClockPoll(g); s.advanceGameClock(1);
    const witness = config.name === 'r' && rElapsed === 1999 ? 'r-expiry' : config.name === 'both' && chapterElapsed === 999 && rElapsed === 0 ? 'r-masks-chapter' : null;
    expiry(input, clockView(g), vmView(s, calls, getBit), witness);
  }
  const alarmCheck = check('alarm-dispatch-and-rearm', '2 selected clocks x3 old thresholds x9 remaining values x5 controlled callback outcomes; not a native interpreter');
  for (const which of ['chapter', 'r']) for (const alarm of [0, 1, 2]) for (const remaining of [-1, 0, 1, 999, 1000, 1001, 1999, 2000, 2001]) for (const callback of ['miss', 'hit', 'rearm0', 'rearm1', 'rearm3']) {
    const input = { which, alarm, remaining, callback }, config = { [which]: 5000, [`${which}Elapsed`]: 5000 - remaining - 1, alarm, event: 7 };
    const g = clockState(config), s = createClockSession(Session, pack, config), calls = installControlledDispatch(s, callback);
    s.pauseRoP3Timers(false); accrue(g, 1); nativeClockPoll(g, { callback: controlledCallback(callback) }); s.advanceGameClock(1);
    const witness = which === 'chapter' ? alarm === 1 && remaining === 999 && callback === 'miss' ? 'alarm-miss'
      : alarm === 0 && remaining === -1 && callback === 'hit' ? 'alarm-no-fallthrough'
        : alarm === 2 && remaining === 1001 && callback === 'rearm3' ? 'alarm-rearm-disarm' : null : null;
    alarmCheck(input, clockView(g), vmView(s, calls, getBit), witness);
  }
  const off = check('chapter-off-alarm-reset', '4 initial clock configurations x3 nonpositive op31 operands x3 alarm states; no loaded-resource guard in native');
  for (const config of configs) for (const raw of [0, 32768, 65535]) for (const alarm of [-1, 0, 5]) {
    const input = { ...config, raw, alarm }, setup = { ...config, alarm, event: alarm === -1 ? -1 : 7 }, g = clockState(setup), s = createClockSession(Session, pack, setup);
    nativeChapterOff(g); runClockOp(s, 31, [raw & 255, raw >> 8, 0]);
    off(input, clockView(g), vmView(s, [], getBit), config.name === 'off' && raw === 0 && alarm === 5 ? 'off-without-loaded-chapter' : null);
  }
  const arithmetic = check('timeplus-signed-byte-control', 'All65536 raw u16 operands xzero/nonzero sign representatives; inactive R, positive chapter result');
  const arithmeticSession = createClockSession(Session, pack, { chapter: 1000 });
  for (let raw = 0; raw <= 65535; raw += 1) for (const sign of [0, 255]) {
    arithmeticSession.game.timer2.limitMs = 1000000000; arithmeticSession.effects.length = 0;
    runClockOp(arithmeticSession, 32, [raw & 255, raw >> 8, sign]);
    arithmetic({ raw, sign }, 1000000000 + nativeTimerDelta(raw, sign) * 1000, arithmeticSession.game.timer2.limitMs);
  }
  const plus = check('timeplus-target-and-negative-limit', '4 clock configurations x6 signed deltas x3 alarm states x3 callback outcomes; direct opcode boundary, not busy interpreter');
  for (const config of configs) for (const delta of [-128, -2, -1, 0, 1, 127]) for (const alarm of [-1, 0, 1]) for (const callback of ['miss', 'hit', 'rearm1']) {
    const input = { ...config, delta, alarm, callback }, setup = { ...config, alarm, event: alarm === -1 ? -1 : 7 };
    const g = clockState(setup), s = createClockSession(Session, pack, setup), calls = installControlledDispatch(s, callback), raw = Math.abs(delta), sign = delta < 0 ? 0 : 1;
    nativeTimePlus(g, raw, sign, controlledCallback(callback)); runClockOp(s, 32, [raw, 0, sign]);
    const witness = callback === 'miss' ? config.name === 'both' && delta === 1 && alarm === -1 ? 'timeplus-target'
      : config.name === 'chapter' && delta === -2 && alarm === -1 ? 'timeplus-negative'
        : config.name === 'chapter' && delta === -1 && alarm === 1 ? 'timeplus-zero' : null : null;
    plus(input, clockView(g), vmView(s, calls, getBit), witness);
  }
  const miniControl = check('minigame-alarm-expiry-suppression-control', '16 slots x2 injected outcomes x3 armed-clock configurations x2 durations x2 alarm states; two zero-ms PLAY resume frames then running duration; synthetic empty scene, not played solutions');
  const miniReturn = check('minigame-first-room-clock-poll', 'Same384 VM bridges, absent or1s alarm with missed handler; first room frame resumes without accrual;1500/3000ms running durations avoid threshold boundary claims');
  for (let slot = 0; slot < 16; slot += 1) for (const outcome of ['success', 'failure']) for (const config of configs.slice(1)) for (const duration of [1500, 3000]) for (const alarm of [-1, 1]) {
    const input = { slot, outcome, config: config.name, duration, alarm }, setup = { ...config, alarm, event: alarm === -1 ? -1 : 7 };
    const s = createClockSession(Session, pack, setup), g = clockState(setup);
    runClockOp(s, 23, [slot, 255]); s.tick(50); assert.equal(s.wait, 'minigame'); assert.equal(s.pendingRequest.slot, slot);
    // TimerPause(0) @0x50114 is a fresh anchor, not a running interval.
    s.advanceGameClock(0); s.advanceGameClock(0); // chapter-before-R resume gate @0x7dfdc
    const calls = installControlledDispatch(s, 'miss'); s.advanceGameClock(duration); accrue(g, duration); nativeClockPoll(g, { mode: 1 });
    miniControl(input, clockView(g), vmView(s, calls, getBit));
    s.resolveMinigame({ id: slot, outcome }); calls.length = 0; g.calls.length = 0;
    s.tick(1); nativeClockPoll(g); // the ExitMiniGame pause resumes with zero accrual
    miniReturn(input, clockView(g), vmView(s, calls, getBit), slot === 7 && outcome === 'success' && config.name === 'r' && duration === 3000 && alarm === -1 ? 'controlled-r-minigame-return' : null);
  }

  const original = check('original-scene-alarm-controls', 'Original scenes22/23/74 local entry, explicit setup answers and actual50ms VM ticks; reviewed alarm-prefix effects only');
  const maps = read('maps.json'), manifest = read('manifest.json'), traces = [], scripts = CLOCK_RECORDS.map((pin) => readReturnRecord(
    readFileSync(resolve(root, '.analysis/rop3/analysis/records', pin.file)), pin, maps.scenes.find((s) => s.id === pin.scene)));
  for (const record of scripts) {
    const scene = record.scene, arms = decode(record.functions[0].hex).filter((o) => [31, 33, 34].includes(o.opcode)).map((o) => ({ opcode: o.opcode, args: [...o.operands] }));
    const chapter = scene === 22 ? 100000 : scene === 23 ? 120000 : 0, r = scene === 74 ? 600000 : 0, alarm = scene === 22 ? 70 : scene === 23 ? 100 : 120;
    assert.deepEqual(arms, [{ opcode: scene === 74 ? 33 : 31, args: scene === 74 ? [88, 2] : [chapter / 1000, 0, 0] }, { opcode: 34, args: [alarm, 0, 3] }]);
    if (scene === 74) {
      assert.equal(record.conditions[3].hex, 'ff03080801fc2802ffffffff09fcb200ffffffff0708');
      assert.equal(record.functions[8].hex, '2201000360280201'); // arm1, bit552
      assert.ok(record.functions[9].hex.startsWith('2100005c115405')); // ROff0, sound17, blocking shake5
    } else assert.ok(record.functions[scene === 22 ? 6 : 4].hex.startsWith('5c075405')); // sound7, blocking shake5
    const boot = await createRoP3Boot({ renderer: dimensionRenderer(manifest), fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
    const setup = await setupClockScene(boot, scene), s = boot.session, calls = [], journal = [], samples = [], g = clockState({ chapter, r, alarm, event: 3 });
    const actualDispatch = s.dispatchEvent;
    s.dispatchEvent = function (trigger, event) {
      calls.push([trigger, event]); const beforePair = [this.game.tickTimeS, this.game.tickEvtNum], hit = actualDispatch.call(this, trigger, event);
      journal.push({ trigger, event, hit, before: beforePair, after: [this.game.tickTimeS, this.game.tickEvtNum], wait: this.wait, queue: this.funcQueue.map((f) => ({ id: f.id, pc: f.pc })) }); return hit;
    };
    original({ scene, point: 'armed' }, clockView(g), vmView(s, calls, getBit));
    let callbackCount = 0, elapsedMs = 0, resumeFrame = true, resumeFrames = 0;
    const callback = (state, event) => {
      assert.equal(event, 3); callbackCount += 1;
      if (scene === 74 && callbackCount === 1) { state.alarm = 1; state.event = 3; }
      if (scene === 74 && callbackCount === 2) nativeROffNoScore(state);
      return true; // Reviewed original condition and synchronous prefix, not arbitrary observed callback state.
    };
    const sample = (duration, point) => {
      assert.equal(duration % 50, 0);
      for (let i = 0; i < duration; i += 50) {
        // TimerOn finishes paused (@0x501ec). Each alarm also pauses the
        // selected clock (@0x51378 / @0x51cac); the reviewed scene-74
        // re-arm prefix returns to room idle, whose next Process resumes
        // with a new anchor (@0x51f28 / @0x51f40). Model these edges from
        // the native call history, independently of the VM's pause flags.
        if (resumeFrame) { resumeFrame = false; resumeFrames += 1; }
        else accrue(g, 50);
        const priorCalls = g.calls.length;
        nativeClockPoll(g, { callback });
        if (g.calls.length !== priorCalls) resumeFrame = true;
        s.tick(50);
      }
      elapsedMs += duration;
      const actual = vmView(s, calls, getBit), expected = clockView(g); original({ scene, point }, expected, actual);
      samples.push({ point, elapsedMs, resumeFrames, expected, actual, wait: s.wait, bit552: Boolean(getBit(s.game, 552)),
        storedRClock: { native: { ...g.r }, web: { limit: s.game.rTimer.limitMs, elapsed: s.game.rTimer.elapsedMs, loaded: s.game.rTimer.loaded } } });
    };
    const untilThreshold = (chapter || r) - alarm * 1000;
    sample(untilThreshold, 'first-before'); sample(50, 'first-equal'); sample(50, 'first-after');
    if (scene === 74) { sample(118950, 'second-before'); sample(50, 'second-equal'); sample(50, 'second-after'); }
    traces.push({ scene, setup, arms, journal, samples });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((p, i) => hashes[i] === sha(readFileSync(p)));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'gameclock-control-flow-and-original-alarm-controls',
    status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    native_sha256: c.native.sha256, reviewed_native: c.reviewed, original_records: CLOCK_RECORDS,
    tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])), checks, witnesses, traces,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['Controlled timer states, callback outcomes and injected minigame verdicts are not original story routes or independent bug counts; unused slot5 included',
      'Native reference covers bounded control flow only, not native CPU, clock epoch, first/last-frame offsets, paint, audio or browser/device scheduling',
      'Minigame VM bridges do not run app scheduling, reducers, result-popup wall time or actual timer-bearing original launch/return scripts',
      'Original scene22/23/74 traces start locally, not New Game; all setup answers are explicit; only alarm threshold/prefix effects, not entire event or ending fidelity',
      'Native alarm miss/rearm differences do not imply all R timers never time out: original scene74 has a separate working120s then1s alarm path',
      'clockView compares activeRLimit, not inactive bookkeeping; original RTimerOff(0) retains limit/elapsed while web clears them; raw fields retained in storedRClock, persistence/score impact unproven',
      'TimePlus is tested at a direct opcode boundary with controlled dispatch, not a busy interpreter; ranking, negative RTimerOff, save/load and lifecycle remain separate'] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-gameclock-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runGameClockAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
