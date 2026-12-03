#!/usr/bin/env node

// Real scene22 retry/item/minigame route and app clock owner. No injected verdict,
// inventory, switches or timer. Native polling is a bounded ARM-derived model.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { parse } from 'espree';
import { dimensionRenderer, readReturnContract, readReturnRecord } from './rop3-return-fast-audit.mjs';
import { decodeBranchTable } from './rop3-minigame-fast-audit.mjs';
import { CLOCK_RECORDS, clockState, clockView, nativeClockPoll, readGameClockContract, setupClockScene } from './rop3-gameclock-fast-audit.mjs';

const OTHER_SLICE = /^(rop3[A-Z]\w*(Slice|Dispatch|Handoff|Overlays|Overlay|Journal)|paintRoP3\w*Overlay\w*)$/;
const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function readClockRouteContract(bytes) {
  const clock = readGameClockContract(bytes), returns = readReturnContract(bytes), native = clock.native;
  // op84/85 wait while Map_isCameraRunning; procCamera's finishing frame
  // still returns BUSY. Audio-only op91/92 precede op84 in scene22 function8.
  assert.equal(decodeBranchTable(native.read(0x49d7c, 103 * 4), 0x49d7c)[84], 0x49fc4);
  for (const [address, word] of [[0x49fc4, 0xeb00a0d9], [0x49fd0, 0xeb00b1c6], [0x49fd4, 0xe3a00001]]) {
    assert.equal(native.read(address, 4).readUInt32LE(), word, `Reviewed effect wait @${address.toString(16)}`);
  }
  const spans = new Map([...clock.reviewed, ...returns.reviewed].map((s) => [`${s.address}:${s.size}`, s]));
  return { native, reviewed: [...spans.values()] };
}

export function readClockRouteRecord(bytes, staged) {
  const record = readReturnRecord(bytes, CLOCK_RECORDS[0], staged);
  assert.equal(record.conditions[3].hex, 'ff03080801fc1101ffffffff08fc1001ffffffff0706');
  assert.ok(record.functions[8].hex.startsWith('5bff5c07540a')); // bit273 -> fn8, no timer write before effect wait
  assert.equal(record.functions[4].hex, '5500025c0c38ff165b08380917603b0000600e0101200a0000');
  assert.equal(record.functions[5].hex, '4a015c0e270301010054054a0038ff185b0855000238ff19600d0101603a0000');
  assert.ok(record.functions[16].hex.endsWith('1706ff')); // actual launch, op23 slot6/back-1
  return { record, firstWait: Object.fromEntries([
    ['success', 5, 13, 24], ['failure', 4, 5, 22],
  ].map(([outcome, fn, offset, text]) => [outcome, { map: 22, function: fn, opcode: 56,
    offset, recordOffset: record.functions[fn].offset + offset, textId: text, text: record.texts[text] }])) };
}

// A missing binding or renderer problem is an AUDIT FAILURE, never a game
// mismatch. Only the observed, rethrown VM double-dispatch busy error is allowed.
export function classifyPollErrors(observations, dataset) {
  const errors = observations.filter((o) => o.error), hostError = dataset.rop3HostError;
  if (!hostError && errors.length === 0) return 'none';
  assert.equal(hostError, 'dispatchEvent: event busy (wait=screenFx, queued=1)', 'Unreviewed host error');
  assert.equal(errors.length, 2, 'The same thrown error must be observed at dispatch and clock owner');
  assert.deepEqual(errors.map((o) => o.method), ['advanceGameClock', 'dispatchEvent']);
  assert.ok(errors.every((o) => o.error === hostError && o.phase === 'first-room-poll'));
  const calls = observations.filter((o) => o.method === 'dispatchEvent');
  assert.equal(calls.length, 2); assert.deepEqual(calls.map((o) => o.args), [[255, 3], [255, 3]]);
  assert.equal(calls[0].result, true); assert.equal(calls[0].before.wait, null);
  assert.equal(calls[0].after.wait, 'screenFx'); assert.equal(calls[1].before.wait, 'screenFx');
  assert.deepEqual(calls[1].before.queue, [{ id: 8, pc: 3 }]);
  return 'double-dispatch-busy';
}

export function extractClockRouteHost(source) {
  const names = new Set(['mountRoP3Minigame', 'ensureRoP3MiniArt', 'parseRoP3MiniTexts', 'rop3MiniStep', 'rop3MiniTextFn', 'rop3MiniRoomEnv',
    'rop3MiniKeyForEvent', 'resolveRoP3Minigame', 'rop3RenderRoomWithBand', 'rop3GameSlice']);
  const methods = new Set(['minigameCreateCtx', 'minigameResolve', 'minigameAdvanceClock', 'minigameBankClock', 'pauseRoP3Timers']), found = new Map(), adapters = new Map();
  const add = (where, name, text) => { assert.equal(where.has(name), false, `Duplicate clock route seam ${name}`); where.set(name, text); };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'FunctionDeclaration' && names.has(n.id?.name)) add(found, n.id.name, source.slice(...n.range));
    if (n.type === 'VariableDeclarator' && n.id?.name === 'rop3Session') {
      for (const p of n.init?.properties ?? []) if (methods.has(p.key?.name)) { assert.ok(p.method); add(adapters, p.key.name, source.slice(...p.range)); }
    }
    for (const v of Object.values(n)) { if (Array.isArray(v)) v.forEach((x) => x?.type && walk(x)); else if (v?.type) walk(v); }
  };
  walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  for (const n of names) assert.ok(found.has(n), `Missing clock route seam ${n}`);
  for (const n of methods) assert.ok(adapters.has(n), `Missing clock route adapter ${n}`);
  return { source: [...found.values(), `const rop3Session=({${[...adapters.values()].join(',\n')}});`].join('\n'),
    hashes: Object.fromEntries([...found, ...adapters].map(([n, t]) => [n, sha(t.replace(/\r\n/g, '\n'))])) };
}

export function clockSnapshot(s, getBit) {
  return { chapter: { ...s.game.timer2 }, r: { ...s.game.rTimer }, rOn: s.game.rTimerOn,
    alarm: [s.game.tickTimeS, s.game.tickEvtNum], bit44: Boolean(getBit(s.game, 44)),
    map: s.mapId, wait: s.wait, queue: s.funcQueue.map((f) => ({ id: f.id, pc: f.pc })) };
}

/** All preparation inputs are explicit. Gameover confirmation resumes the
 * original retry tail, whose op38 grants item45. No local inventory fabrication. */
export async function setupTimedPressRoute(boot) {
  const entry = await setupClockScene(boot, 22), s = boot.session, inputs = [], checkpoints = [];
  assert.ok(!s.game.itemSlots.includes(45), 'Fresh scene22 must not already supply the retry item');
  checkpoints.push({ point: 'entry', inventory: [...s.game.itemSlots], limit: s.game.timer2.limitMs, elapsed: s.game.timer2.elapsedMs });
  let ticks = 0;
  const input = (method, ...args) => { inputs.push({ method, args, map: s.mapId, wait: s.wait, text: s.dialogue?.textId ?? null }); s[method](...args); };
  const one = () => {
    if (s.error) throw s.error;
    // counted box ([em+0x80] dwell > 0): OK is ignored natively; it closes on frames
    if (s.wait === 'dialogue' && !(Number.isInteger(s.dialogue?.dwell) && s.dialogue.dwell > 0)) input('advanceDialogue');
    else if (s.wait === 'popup') input('dismissPopup');
    else { assert.ok(!['select', 'minigame', 'gameover', 'credits'].includes(s.wait), `Unreviewed preparation wait ${s.wait}`); if (s.wait === 'dialogue') boot.tickDialogueReveal(); /* one tickTextBox @0x48384 frame: the counted dwell drains only once the whole string is typed */ s.tick(50); ticks += 1; }
  };
  const settle = () => {
    for (let i = 0; i < 2000; i += 1) {
      if (s.wait === null && s.funcQueue.length === 0) return;
      if (['select', 'minigame', 'gameover', 'credits'].includes(s.wait)) return;
      one();
    }
    throw new Error('Timed press preparation did not settle');
  };
  for (let i = 0; i < 10000 && s.wait !== 'gameover'; i += 1) one();
  assert.equal(s.wait, 'gameover'); assert.equal(s.pendingRequest.id, 5);
  checkpoints.push({ point: 'original-timeout', map: s.mapId, gameover: s.pendingRequest.id, elapsed: s.game.timer2.elapsedMs });
  input('resolveGameOver'); settle(); assert.equal(s.mapId, 22); assert.equal(s.wait, null);
  assert.ok(s.game.itemSlots.includes(45), 'Item45 must come from the original retry tail');
  checkpoints.push({ point: 'retry', inventory: [...s.game.itemSlots], limit: s.game.timer2.limitMs, elapsed: s.game.timer2.elapsedMs });
  const inspect = () => {
    assert.ok(s.game.zones.some((z) => z.enabled !== false && z.eventId === 9), 'Event9 must be a live original zone'); input('inspect', 9); settle();
  };
  inspect(); // first inspection sets bit267 through original function14
  for (let i = 0; i < 10000 && s.game.timer2.limitMs - s.game.timer2.elapsedMs > 1500; i += 1) { one(); settle(); }
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 1500); assert.equal(s.game.tickTimeS, 1);
  input('confirmItemUseSlot', s.game.itemSlots.indexOf(45)); inspect();
  assert.equal(s.wait, 'minigame'); assert.equal(s.pendingRequest.slot, 6); assert.equal(s.game.timer2.elapsedMs, 98500);
  return { entry, inputs, ticks, checkpoints, request: { ...s.pendingRequest }, timer: { ...s.game.timer2 }, alarm: [s.game.tickTimeS, s.game.tickEvtNum] };
}

export function createClockRouteHost(host, boot, renderer, modules, fetchJson, touchLayouts, { stopReturnDrain = false } = {}) {
  const [rules, contract, touch, layouts, sprite, state] = modules, s = boot.session, canvas = { dataset: {} }, events = [], observations = [];
  const noop = () => {}, surface = { status: () => ({ mounted: false, running: false, freed: false, done: false }), tick: noop, paint: noop, unmount: noop };
  let phase = 'mount';
  for (const name of ['advanceGameClock', 'dispatchEvent', 'advanceDialogue', 'respondSelect', 'dismissPopup']) {
    const original = s[name];
    s[name] = function (...args) {
      const row = { phase, method: name, args, text: this.dialogue?.textId ?? null, before: clockSnapshot(this, state.getSwitchEventRop3) }; observations.push(row);
      try { const result = original.apply(this, args); row.result = typeof result === 'boolean' || typeof result === 'string' || result === null ? result : 'snapshot'; return result; }
      catch (e) { row.error = e.message; throw e; }
      finally { row.after = clockSnapshot(this, state.getSwitchEventRop3); }
    };
  }
  if (stopReturnDrain) {
    // Explicit counterfactual CONTROL, not the shipping app. Only suppress its
    // automatic drain; later dialogue confirmations are recorded player inputs.
    boot.runToIdle = (limit) => { events.push({ type: 'suppressed-return-drain', limit }); return { idle: !s.busy, steps: 0, wait: s.wait }; };
  }
  const bindings = { rop3: boot, rop3Mini: null, rop3MiniTexts: null, rop3HostArt: null, renderer, canvas, fetchJson, Uint8Array,
    rop3GameStarted: true, rop3SliceBusy: false, rop3PumpDrainWaits: false, rop3SelectFrameNo: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Fx: { lastMap: s.mapId }, rop3DialoguePaging: { pageIndex: 0 },
    rop3TouchLayouts: touchLayouts,
    createRoP3Stu: layouts.createRoP3Stu, rop3MiniStuPages: touch.stuPagesForSlot,
    createRoP3MiniGame: rules.createMiniGame, stepRoP3MiniGame: rules.stepMiniGame, rop3MiniKeyPressed: rules.miniKeyPressed, rop3MiniKeyReleased: rules.miniKeyReleased, rop3MiniTouch: rules.miniTouch, rop3MiniFrame: rules.miniFrame, rop3MiniTimerRemaining: rules.timerRemaining, rop3WorldNav: null,  disposeRoP3MiniGame: rules.disposeMiniGame,
    ROP3_MG_KEY: rules.KEY, ROP3_MG_POPUP: contract.POPUP, ROP3_MG_SUC_SWITCH: rules.SUC_SWITCH, ROP3_MG_FAIL_SWITCH: rules.FAIL_SWITCH,
    artRecordRoP3: contract.artRecord, imbRecordRoP3: contract.imbRecord, parseSpriteRecord3: sprite.parseSpriteRecord3,
    getSwitchEventRop3: state.getSwitchEventRop3,
    rop3Host: { audio: { handle(e) { events.push({ type: 'audio-request', event: e }); } }, title: surface, gameover: surface, credits: surface, select: surface },
    syncRoP3SelectMount: noop, syncRoP3DialoguePaging: noop, publishRoP3MiniState: noop, publishRoP3VmState: noop,
    drainRoP3Audio: noop, rop3FinishWorldDispatchJournal: noop, ensureRoP3GameOverMount: noop, ensureRoP3CreditsMount: noop,
    async refreshRoP3RoomAfterTerminal() { throw new Error('Clock route does not implement terminal surfaces'); },
    async rop3PaintRoomAndDialogue() { events.push({ type: 'dialogue-paint-request' }); },
    publishRoP3RoomStats(room) { events.push({ type: 'room-render', room, scene: boot.currentSceneId, vmMap: s.mapId }); },
    rop3ResetWorldNav() { events.push({ type: 'nav-reset-request' }); },
    async paintRoP3HudBandFromLoop() { events.push({ type: 'hud-request' }); },
    notify(message) { events.push({ type: 'notify', message }); },
  };
  const actual = vm.runInNewContext(`${host.source}\n({mount:mountRoP3Minigame,slice:rop3GameSlice,
    state:()=>rop3Mini?.state??null,art:()=>rop3Mini?.art??null,stu:()=>rop3Mini?.stu??null,
    key:key=>rop3MiniStep({type:'key',key:rop3MiniKeyForEvent({key})})})`,
  // Other pack-3 owners' per-slice publishers inside rop3GameSlice (world
  // dispatch, menus, journals, overlays) are outside this audit: inert no-ops.
  new Proxy(bindings, { has: (t, k) => k in t || OTHER_SLICE.test(String(k)), get: (t, k) => (k in t ? t[k] : (OTHER_SLICE.test(String(k)) ? noop : globalThis[k])) }));
  const check = () => {
    assert.ok(!canvas.dataset.rop3MiniError, canvas.dataset.rop3MiniError); assert.ok(!canvas.dataset.rop3HostError, canvas.dataset.rop3HostError);
    const error = observations.find((o) => o.error); assert.ok(!error, `Unexpected VM error: ${error?.error}`);
  };
  return { state: actual.state, events, observations, dataset: canvas.dataset, setPhase(p) { phase = p; },
    async mount() {
      actual.mount(); for (let i = 0; !actual.art() && !canvas.dataset.rop3MiniError && i < 1000; i += 1) await Promise.resolve();
      check(); assert.ok(actual.art() && actual.stu(), 'Actual asynchronous art/STU mount must settle');
      for (const bank of ['t/T_MINI', 't/T_TOUCH_MINI']) assert.equal(actual.art().texts?.[bank]?.length, 70, 'No degraded text-bank mount'); assert.ok(!canvas.dataset.rop3MiniTextError); // both MiniGame_LoadMiniGame banks (4 and 0xb)
    },
    key(key) { actual.key(key); check(); },
    async slice({ allowHostError = false } = {}) { await actual.slice(); if (!allowHostError) check(); },
    async finish() {
      assert.ok(['success', 'failure'].includes(actual.state()?.popup)); phase = 'return'; actual.key('Enter');
      // Press slots 6/7 act on the key inside MiniGame_KeyPressed; every other
      // slot latches it for the next frame's KeyProc (@0x7d774), so the result
      // close needs one mini frame.
      for (let i = 0; !canvas.dataset.rop3MiniOutcome && i < 1000; i += 1) { await Promise.resolve(); if (i === 100 && actual.state()) await actual.slice(); }
      assert.ok(canvas.dataset.rop3MiniOutcome); check(); assert.equal(actual.state(), null);
    } };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
function pollView(s, calls, getBit) {
  const g = clockState({ chapter: s.game.timer2.limitMs, r: s.game.rTimerOn ? s.game.rTimer.limitMs : 0, alarm: s.game.tickTimeS, event: s.game.tickEvtNum });
  g.timeout = Boolean(getBit(s.game, 44)); g.calls = calls; return clockView(g);
}

export async function runClockRouteAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-gameclock-fast-audit.mjs', 'rop3-return-fast-audit.mjs', 'rop3-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((p) => resolve(HERE, p))];
  const hashes = files.map((p) => sha(readFileSync(p))), c = readClockRouteContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const load = (p) => import(pathToFileURL(resolve(root, p)).href), read = (p) => JSON.parse(readFileSync(resolve(root, 'public/assets3', p)));
  const [{ createRoP3Boot }, ...modules] = await Promise.all(['src/packs/rop3/core/boot.js', 'src/packs/rop3/core/minigames/index.js',
    'src/packs/rop3/core/minigames/contract.js', 'src/packs/rop3/core/minigames/touch.js', 'src/packs/rop3/resources/touch-layout.js', 'src/packs/rop3/render/sprite.js', 'src/packs/rop3/core/state.js'].map(load));
  const getBit = modules[5].getSwitchEventRop3, pin = CLOCK_RECORDS[0], manifest = read('manifest.json'), scene = read('maps.json').scenes.find((s) => s.id === 22);
  const script = readClockRouteRecord(readFileSync(resolve(root, '.analysis/rop3/analysis/records', pin.file)), scene);
  const host = extractClockRouteHost(readFileSync(resolve(root, 'src/packs/rop3/index.js'), 'utf8')), routes = [], checks = [];
  const touchLayouts = modules[3].loadTouchLayouts(read('shell-records.json'));
  const check = (id, scope) => { const row = { id, scope, cases: 0, mismatches: 0 }; checks.push(row);
    return (expected, actual) => { row.cases += 1; if (JSON.stringify(expected) !== JSON.stringify(actual)) row.mismatches += 1; }; };
  const suppression = check('actual-mini-play-suppression', 'Four actual mounted slot6 routes,200ms intro/result holds and real success/timeout; no clock event during minigame');
  const waits = check('actual-return-uncommanded-answers', 'Four result-confirmation observations; two shipping host, two explicitly labelled suppressed-drain controls');
  const poll = check('actual-first-room-alarm-dispatch', 'Same four before-poll states, independently reviewed native alarm path; not native CPU or New Game');
  const timeoutWait = check('actual-timeout-first-player-wait', 'Same four first-poll continuations to original fn8 text35, then200ms held dialogue; not the complete timeout ending');
  for (const stopReturnDrain of [false, true]) for (const outcome of ['success', 'failure']) {
    const renderer = dimensionRenderer(manifest), boot = await createRoP3Boot({ renderer, fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
    const setup = await setupTimedPressRoute(boot), s = boot.session, h = createClockRouteHost(host, boot, renderer, modules, async (p) => read(p), touchLayouts, { stopReturnDrain });
    await h.mount(); const frames = [], introBefore = clockSnapshot(s, getBit);
    h.setPhase('intro-hold'); for (let i = 0; i < 4; i += 1) await h.slice(); const introAfter = clockSnapshot(s, getBit);
    h.key('Enter'); h.setPhase('play'); let presses = 0, slices = 0;
    while (h.state()?.popup === 'play' && slices < 220) {
      if (outcome === 'success') { h.key('Enter'); presses += 1; }
      if (h.state()?.popup === 'play') { await h.slice(); slices += 1; }
      frames.push({ presses, slices, popup: h.state()?.popup, gauge: h.state()?.gauge, timer: clockSnapshot(s, getBit) });
    }
    assert.equal(h.state()?.popup, outcome, 'Reducer must earn the result; no verdict injection');
    const resultBefore = clockSnapshot(s, getBit); h.setPhase('result-hold'); for (let i = 0; i < 4; i += 1) await h.slice();
    const resultAfter = clockSnapshot(s, getBit), miniDispatches = h.observations.filter((o) => o.method === 'dispatchEvent');
    suppression({ introUnchanged: true, resultUnchanged: true, timerDispatches: 0 },
      { introUnchanged: JSON.stringify(introBefore) === JSON.stringify(introAfter), resultUnchanged: JSON.stringify(resultBefore) === JSON.stringify(resultAfter), timerDispatches: miniDispatches.length });
    await h.finish(); const returnEnd = clockSnapshot(s, getBit), uncommanded = h.observations.filter((o) => o.phase === 'return' && ['advanceDialogue', 'respondSelect', 'dismissPopup'].includes(o.method));
    waits(0, uncommanded.length);
    h.setPhase('explicit-return'); const explicit = [];
    for (let i = 0; (s.wait !== null || s.funcQueue.length > 0) && i < 1000; i += 1) {
      if (s.wait === 'dialogue' && !(Number.isInteger(s.dialogue?.dwell) && s.dialogue.dwell > 0)) { explicit.push({ method: 'advanceDialogue', text: s.dialogue?.textId }); s.advanceDialogue(); }
      else if (s.wait === 'popup') { explicit.push({ method: 'dismissPopup' }); s.dismissPopup(); }
      else { assert.ok(!['select', 'minigame', 'gameover', 'credits'].includes(s.wait), 'Unreviewed return wait'); await h.slice(); }
    }
    assert.equal(s.wait, null); assert.equal(s.funcQueue.length, 0); assert.equal(s.mapId, 22); assert.equal(getBit(s.game, 273), 1);
    assert.equal(s.game.rTimerOn, false, 'This reviewed route uses only the chapter timer'); assert.equal(s.skipping, false);
    const beforePoll = clockSnapshot(s, getBit), g = clockState({ chapter: beforePoll.chapter.limitMs,
      chapterElapsed: beforePoll.chapter.elapsedMs + 50, alarm: beforePoll.alarm[0], event: beforePoll.alarm[1] });
    g.timeout = beforePoll.bit44; nativeClockPoll(g, { callback: () => true }); // original fn8 starts screen effect, no rearm at this poll
    h.setPhase('first-room-poll'); const mark = h.observations.length; await h.slice({ allowHostError: true });
    const pollObservations = h.observations.slice(mark), dispatches = pollObservations.filter((o) => o.method === 'dispatchEvent');
    const pollError = classifyPollErrors(pollObservations, h.dataset);
    const expected = clockView(g), actual = pollView(s, dispatches.map((o) => o.args), getBit); poll(expected, actual);
    const afterPoll = clockSnapshot(s, getBit), pollDataset = { ...h.dataset }, prefixMark = h.observations.length;
    h.setPhase('timeout-prefix'); let prefixSlices = 0;
    while (s.wait !== 'dialogue' && prefixSlices < 500) {
      assert.ok(!['select', 'minigame', 'gameover', 'credits'].includes(s.wait), 'Unreviewed timeout prefix wait');
      await h.slice({ allowHostError: true }); prefixSlices += 1; // already-classified error remains in the real app dataset
    }
    const firstTimeoutWait = { map: s.mapId, wait: s.wait, textId: s.dialogue?.textId ?? null }, heldBefore = clockSnapshot(s, getBit);
    h.setPhase('timeout-dialogue-hold'); for (let i = 0; i < 4; i += 1) await h.slice({ allowHostError: true });
    const prefixObservations = h.observations.slice(prefixMark), heldAfter = clockSnapshot(s, getBit);
    assert.ok(prefixObservations.every((o) => !o.error), 'New VM error during the timeout continuation');
    assert.equal(h.dataset.rop3HostError, pollDataset.rop3HostError, 'New host error during the timeout continuation');
    assert.ok(!h.dataset.rop3MiniError);
    assert.equal(script.record.functions[8].hex.slice(24, 30), '38ff23'); // first op56 at byte12, text35
    timeoutWait({ map: 22, wait: 'dialogue', textId: 35, uncommandedAnswers: 0, heldUnchanged: true },
      { ...firstTimeoutWait, uncommandedAnswers: prefixObservations.filter((o) => ['advanceDialogue', 'respondSelect', 'dismissPopup'].includes(o.method)).length,
        heldUnchanged: JSON.stringify(heldBefore) === JSON.stringify(heldAfter) });
    routes.push({ outcome, mode: stopReturnDrain ? 'suppressed-return-drain-control' : 'shipping-host', setup, presses, slices, frames,
      introBefore, introAfter, resultBefore, resultAfter, returnEnd, expected_first_player_wait: script.firstWait[outcome],
      uncommanded, explicit, beforePoll, expectedPoll: expected, actualPoll: actual, pollError,
      afterPoll, timeoutPrefix: { slices: prefixSlices, firstWait: firstTimeoutWait, heldBefore, heldAfter },
      observations: h.observations, dataset: { ...h.dataset }, events: h.events, loaded_images: renderer.loads });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((p, i) => hashes[i] === sha(readFileSync(p)));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'original-scene22-timed-press-and-app-clock-owner',
    status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    native_sha256: c.native.sha256, reviewed_native: c.reviewed, original_records: [pin], host_sha256: host.hashes,
    tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])), checks, routes,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['Local scene22 entry followed by original timeout/retry/item-use route, not New Game or physical gameover/menu/cursor input',
      'Two shipping-host paths and two labelled suppressed-drain controls, not four independent original routes; explicit facade/key inputs, no state/verdict/clock injection',
      'Native poll reference takes the recorded before-poll state and a50ms input; not native CPU, full interpreter equivalence or exact device event/render cadence',
      'Dimension-only transparent images, real mount/STU/sprite/room functions; HUD/dialogue/audio/nav surfaces are recorded requests, not decoded pixel/audio evidence',
      'Other minigames, other clock-bearing launch/return sites, all prior story states, lifecycle, actual R routes and complete timeout ending remain unchecked'] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-clock-route-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runClockRouteAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
