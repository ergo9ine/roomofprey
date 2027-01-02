#!/usr/bin/env node

// Controlled save/load domains and actual app owners. No browser storage,
// native CPU, 100-hour gameplay, physical input or raster/paint certification.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import {
  createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources,
} from './rop1-audio-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const NATIVE = '.analysis/rop4/native/libroomofprey1.arm32';
const sha = b => createHash('sha256').update(b).digest('hex');
export const CHECKPOINT_BANKS = Object.freeze([
  { name: 'charBytes', offset: 2, size: 7 }, { name: 'keywordBytes', offset: 9, size: 21 },
  { name: 'questBytes', offset: 30, size: 14 }, { name: 'eventBytes', offset: 44, size: 27 },
  { name: 'minimapBytes', offset: 71, size: 8 }, { name: 'underBytes', offset: 222, size: 3 },
]);
export const SAVE_HOST_NAMES = Object.freeze(['requestQuickSave', 'ensureQuickSaveCommit', 'requestQuickSavePaint',
  'stampQuickSavePaint', 'quickSaveOwnsInput', 'ackQuickSave', 'quitMenuSave', 'ensureSavingCommit',
  'loadFromSlot', 'swapSession', 'timerRemainingMs', 'pauseTimer', 'resumeTimer', 'stopTimer',
  'shouldResumeTimer', 'mapTitleText', 'dialogueKeyOf',
  // Pack1 QuikSave is a Process/Render state machine, not an awaiting request (26d8ddcc..):
  // requestQuickSave only queues the key on the room cursor owner, the room Process opens it
  // (processQuickSaveOpen, gated by pendingQuickSaveIsCurrent) and each scheduled Render
  // (processQuickSaveRender) advances OPEN -> WRITE -> storage write -> DONE or fails the owner.
  // These are the real owners under audit, so they are extracted (and hashed), never stubbed.
  'currentNativeCursorOwner', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen',
  'processQuickSaveRender', 'quickSaveIsCurrent', 'failQuickSave',
  // loadFromSlot hands the session's Pack1 _useData to loadGame (process memory, real pure helper).
  'nativeUseDataForSession',
  // Pack1 Quit-tab save is likewise owned by the scheduled QuitMenu_Render (state3 -> 2 -> write -> 1).
  'processNativeQuitSaveRender',
  // loadFromSlot / swapSession anchor the restored playtime on the monotonic touch clock.
  'gameTouchClock']);

export function readCheckpointContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  const branch = (at, target, condition = 14) => {
    const w = word(at); assert.equal((w >>> 25) & 7, 5); assert.equal(w >>> 28, condition);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
  };
  for (const args of [[0x3bf64, 0x3d094], [0x3bf70, 0x5e37c], [0x3bf84, 0x3c4c0],
    [0x3bf94, 0x5e37c], [0x3bfb4, 0x5e5d8], [0x3bde8, 0x4a4a4], [0x3bdf8, 0x5e3f0],
    [0x3bdfc, 0x3d190], [0x3be08, 0x5e3f0], [0x3c4cc, 0x3c4e4, 13], [0x3c4e4, 0x3c4d8, 1],
    [0x3c4f0, 0x3c4d8, 9], [0x3c4f4, 0x3c4d0], [0x5b8f0, 0x5b900, 0], [0x5b8f8, 0x5b90c, 0],
    [0x5b90c, 0x3be64], [0x5b948, 0x5b8d4], [0x3da1c, 0x3d0cc], [0x3da24, 0x3d6d8],
    [0x3da28, 0x5b774], [0x3bd08, 0x3be20, 11], [0x5e400, 0x5e3c0], [0x5e410, 0x5e3c0]]) branch(...args);
  for (const [at, expected] of [[0x3be70, 0xe3a08f45], [0x3bf90, 0xe1c700f0], [0x3be14, 0xe1c300f0],
    [0x5b914, 0xe3a0101e], [0x5b918, 0xe3a02050], [0x5b900, 0xe3a03002], [0x5b920, 0xe3a03001]]) {
    assert.equal(word(at), expected, `Reviewed save instruction @${at.toString(16)}`);
  }
  // Follow the actual PC-relative literal, not the preceding adjacent bank.
  const literal = at => { const w = word(at); assert.equal((w >>> 16) & 15, 15);
    return word(at + 8 + ((w & 0x800000) ? 1 : -1) * (w & 0xfff)); };
  const got = 0x3be94 + literal(0x3be7c), playtimeSlot = literal(0x3bf74);
  assert.equal(got, 0x766b0); assert.equal(playtimeSlot, 0x3b0); assert.equal(word(got + playtimeSlot), 0x829c8);
  assert.equal(0x3bcf4 + literal(0x3bce0), got);
  const bankBindings = [
    ['charBytes', 0x3bea4, 0x3bd2c, 0x8bdb0], ['keywordBytes', 0x3bec0, 0x3bd4c, 0x8bd78],
    ['questBytes', 0x3bed4, 0x3bd60, 0x8bcd0], ['eventBytes', 0x3bee8, 0x3bd74, 0x8bdb8],
    ['minimapBytes', 0x3bf0c, 0x3bd98, 0x8bce8], ['underBytes', 0x3bf3c, 0x3bdc8, 0x8bce4],
  ].map(([name, writer, reader, global]) => {
    const address = got + literal(writer); assert.equal(got + literal(reader), address); assert.equal(word(address), global);
    return { name, address, global };
  });
  const cap = word(0x3c4f8); assert.equal(cap, 359999000);
  const spans = [[0x3be64, 416], [0x3bcdc, 392], [0x3c4c0, 60], [0x4a4a4, 104],
    [0x5e37c, 172], [0x3d094, 40], [0x3d0cc, 120], [0x3d190, 48], [0x3d6d8, 108],
    [0x5b774, 48], [0x5b8d4, 96], [0x5b934, 36], [0x3da18, 32], [got + playtimeSlot, 4], ...bankBindings.map(b => [b.address, 4])];
  return { native, cap, bankBindings, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export function nativeSavedPlaytime(value, cap = 359999000) {
  assert.ok(Number.isSafeInteger(value) && value >= 0, 'Reviewed save inputs are nonnegative safe integer milliseconds');
  assert.equal(cap, 359999000); return Math.min(value, cap);
}
export function nativeClockRecord(remaining, playtime) {
  assert.ok(Number.isSafeInteger(remaining) && remaining >= 0);
  const bytes = Buffer.alloc(16); bytes.writeBigInt64LE(BigInt(remaining), 0);
  bytes.writeBigInt64LE(BigInt(nativeSavedPlaytime(playtime)), 8); return bytes;
}

/** Sparse JS bytes represent native zero-filled fixed banks. Out-of-bank
 * values are not accepted as native-domain evidence. */
export function fixedBank(bytes, size) {
  assert.ok(Array.isArray(bytes) && bytes.length <= size);
  assert.ok(bytes.every(b => Number.isInteger(b) && b >= 0 && b <= 255));
  return Array.from({ length: size }, (_, i) => bytes[i] ?? 0);
}

export function checkpointContext() {
  const map = id => ({ id, musicId: 0, imageId: 0, floor: 'audit', name: `empty${id}`, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } });
  return { mapsJson: { maps: [map(110), map(105)] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } };
}
export function checkpointMemory() {
  const data = new Map(), writes = [];
  return { data, writes, getItem: key => data.get(key) ?? null,
    setItem(key, value) { data.set(key, String(value)); writes.push({ key, value: String(value) }); }, removeItem: key => data.delete(key) };
}
function freshSession(core, context) { const s = new core.GameSession(context); s.enterMap(110); assert.equal(s.wait, null); assert.equal(s.funcQueue.length, 0); return s; }

/** Actual save/load/clock owners over explicit I/O doubles. Paint receipts
 * are supplied test inputs, NOT successful raster compositions. Menu open/
 * close is an adapter boundary, not tested physical Quit-menu navigation. */
export function createCheckpointHost(host, modules, { playtime = 0, remaining = 1500, running = true, mode = 'quick', storage = checkpointMemory() } = {}) {
  assert.ok(['quick', 'quit'].includes(mode)); nativeSavedPlaytime(playtime);
  assert.ok(Number.isSafeInteger(remaining) && remaining >= 0 && typeof running === 'boolean', 'Reviewed host clock domain');
  const { core, saves } = modules, context = checkpointContext(), session = freshSession(core, context);
  const events = [], sleepers = []; let now = 1000000, menuOpen = mode === 'quit';
  let notice = { epoch: 1, rev: 0, noticeKind: null }, generation = 1;
  const noop = () => {}, surface = { reset: noop, resetSession: noop }, menu = {
    isOpen: () => menuOpen, snapshot: () => ({ ...notice }),
    showNotice(text, _owner, kind, width) { notice = { ...notice, rev: notice.rev + 1, noticeKind: kind }; events.push({ type: 'notice', text, kind, width }); },
    ackNotice() { notice = { ...notice, noticeKind: null }; },
  };
  const clock = () => now, sleepMs = () => new Promise(resolve => sleepers.push(resolve));
  const ctx = createRop1AuditContext({
    // Structural seams are installed before the real Pack-1 lane stack runs.
    session, screen: 'game', halt: null, mg: null, paused: false, request: 1,
    gate: { isCurrent: t => t === generation, issue: () => ++generation }, fingerprint: 'controlled-checkpoint-audit',
    storage, localStorage: storage, dom: { canvas: { setAttribute: noop, focus: noop } },
    GameSession: core.GameSession, mapsJsonRaw: context.mapsJson, spritesJsonRaw: context.spritesJson,
    imageDimensions: context.imageDimensions, maps: new Map(context.mapsJson.maps.map(m => [m.id, m])),
    currentProfile: () => session.profile, nativeMenu: menu, secondary: mode === 'quit' ? { kind: 'quit', owner: 1 } : null,
    minimapController: { isOpen: () => false, forceClose: noop }, quickSaveGen: 0, quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 }, quitSaveGen: 0, menuPaintIdentity: { epoch: 1, rev: 0, seq: 0 },
    playtimeMs: playtime, lastPlaytimeTick: now, retainedNativePlaytimeAnchor: now,
    timerRun: { running, endsAt: now + remaining, remainingMs: remaining, minutes: 1 }, timerExpired: false,
    // The browser timer-strip image is display I/O; the supplied decoded receipt keeps
    // loadFromSlot's native timer-strip transaction synchronous in this headless host.
    mgTimerStripDecoded: { width: 0, height: 0 }, mgTimerStripTask: null,
    // Both real clocks: options-saves' wallNow() prefers runtime.perfNow (injected
    // from performance.now) while the room/native owners sample Date.now.
    Date: class extends Date { static now() { return now; } }, performance: { now: clock },
    api: { sleepMs, gameTouchClock: clock },
    sleepMs, gameTouchClock: clock,
    hideFrameError: noop, showFrameError: (text, options) => events.push({ type: 'error-surface', text, options }),
    notify: text => events.push({ type: 'status-only-notice', text }), menuUiText: (id, fallback) => `${id}:${fallback}`,
    lastPanelSig: null, syncChrome: noop, paintOwner: { busy: () => false, reset: noop },
    renderGame: () => { events.push({ type: 'render-request' }); }, requestMenuPaint: () => { events.push({ type: 'menu-paint-request' }); },
    destroyMinigame: noop, closeNativeMenuSilent: () => { menuOpen = false; }, closeTitleMenuSilent: noop,
    audioOwner: surface, playingBgmKey: null, bgmPlayOk: true, pendingActions: [], menuRepaintWanted: null,
    lastSnap: null, lastMapId: null, lastDialogueKey: null, pageIndex: 0, pagesCache: { key: null, pages: [] },
    revealShown: 0, gameFrame: 0, portraits: surface, placedSprites: surface, lastPlacedMapId: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, lastGeometry: null,
    trackKeyFor: () => null, ensureTrack: noop, INSPECT: false,
    // Room Process owner state read by the real request/open/Render owners: the real
    // NativeCursorInput carries the queued key; the rest start at their fresh-run values.
    nativeCursorOwner: null, pendingNativeQuickSave: null, pendingNativeQuitSave: null, pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null, retainedNativePlaytimePaused: false,
    // pendingQuickSaveIsCurrent's admission gate: showFrameError here is a recording double and no frame-error owner is ever mounted.
    frameErrorOwnsGameplay: () => false, GAME_PACK: { id: 1 }, retainedNativeUseData: [-1, -1, -1],
  }, host?.hostModules ?? null);
  // One scheduled QuikSave_Render of the real owner (the host's Render step calls it with the request).
  const render = () => mode === 'quick' ? ctx.processQuickSaveRender(ctx.request) : ctx.processNativeQuitSaveRender(ctx.request);
  const snapshot = () => JSON.parse(JSON.stringify({ playtime: ctx.playtimeMs, timer: ctx.timerRun,
    phase: ctx.quickSaveState?.phase ?? null, notice: menu.snapshot().noticeKind, map: ctx.session.mapId,
    wait: ctx.session.wait, queue: ctx.session.funcQueue.map(f => ({ id: f.id, pc: f.pc })), request: ctx.request }));
  const paint = () => {
    // The supplied receipt is for the picture drawn by a scheduled Render, so that Render
    // runs first (OPEN -> WRITE shows SAVING only, never a write) and the receipt is stamped from
    // the state it left. The receipt itself is still a supplied input, not a raster composition.
    render();
    if (mode === 'quick') ctx.quickSavePaint = { gen: ctx.quickSaveState.gen, seq: ctx.quickSavePaint.seq + 1, phase: ctx.quickSaveState.phase };
    else ctx.menuPaintIdentity = { epoch: notice.epoch, rev: notice.rev, seq: ctx.menuPaintIdentity.seq + 1 };
    events.push({ type: 'supplied-paint-receipt', phase: ctx.quickSaveState?.phase ?? notice.noticeKind });
  };
  const wake = async () => {
    for (const done of sleepers.splice(0)) done(); for (let i = 0; i < 20; i += 1) await Promise.resolve();
    // The following scheduled Renders consume the receipt (write) or time out, until the owner
    // settles (DONE/failed/replaced). Bounded: OPEN -> WRITE -> write/fail is at most three Renders.
    const settling = () => mode === 'quick' ? ctx.quickSaveState && ctx.quickSaveState.phase !== 1 : ctx.pendingNativeQuitSave;
    for (let i = 0; i < 3 && settling() && render(); i += 1);
  };
  return { ctx, storage, events, snapshot, paint, wake, advance(ms) { assert.ok(ms >= 0); now += ms; },
    begin() {
      if (mode !== 'quick') return ctx.quitMenuSave();
      const task = ctx.requestQuickSave();
      // The callback only reserved the key; the room Process opens it (admitted owner, same request).
      assert.ok(ctx.pendingNativeQuickSave, 'requestQuickSave must reserve a pending QuikSave owner');
      ctx.processQuickSaveOpen(ctx.request); assert.equal(ctx.quickSaveState?.phase, 3);
      return task;
    },
    leave() {
      if (mode === 'quick') {
        if (!ctx.ackQuickSave()) return false;
        // The restored GameFrame owner resumes both clocks at the NEXT room Process (gameStep consumer
        // of pendingRoomTimerResume); that boundary is applied here with the identical owner checks.
        const r = ctx.pendingRoomTimerResume; assert.ok(r && r.session === ctx.session && r.timer === ctx.timerRun && r.playtime === true);
        ctx.pendingRoomTimerResume = null; ctx.retainedNativePlaytimePaused = false; ctx.lastPlaytimeTick = now; ctx.resumeTimer(); return true;
      } menu.ackNotice(); menuOpen = false; ctx.secondary = null; ctx.resumeTimer(); return true; },
    load() { ctx.loadFromSlot(saves.QUICK_SLOT); return snapshot(); } };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runCheckpointAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop1-minigame-fast-audit.mjs', 'rop1-audio-fast-audit.mjs', 'source-fingerprint.mjs'].map(p => resolve(HERE, p))];
  const toolHashes = files.map(p => sha(readFileSync(p))), c = readCheckpointContract(readFileSync(resolve(root, NATIVE)));
  const load = p => import(pathToFileURL(resolve(root, p)).href);
  const [core, saves] = await Promise.all(['src/packs/rop1/application/vm.js', 'src/packs/rop1/application/saves.js', 'src/packs/rop1/presentation/ui/native-quick-save.js', 'src/packs/rop1/application/player-actions.js'].map(load));
  const hostModules = await loadRop1AuditHostModules(root);
  const modules = { core, saves }, context = checkpointContext(), host = {
    ...extractHostFunctions(readRop1HostSources(root), SAVE_HOST_NAMES), root, hostModules,
  };
  const checks = [], routes = [], check = (id, scope) => { const row = { id, scope, cases: 0, mismatches: 0, examples: [] }; checks.push(row);
    return (expected, actual, input) => { row.cases += 1; if (JSON.stringify(expected) !== JSON.stringify(actual)) { row.mismatches += 1;
      if (row.examples.length < 4) row.examples.push({ input, expected, actual }); } }; };
  const bankCheck = check('checkpoint-fixed-banks', '80 native bank byte positions x256 values; isolated synthetic map110, not all joint states or story entry branches');
  const session = freshSession(core, context), memory = checkpointMemory();
  for (const field of CHECKPOINT_BANKS) for (let offset = 0; offset < field.size; offset += 1) for (let value = 0; value < 256; value += 1) {
    for (const bank of CHECKPOINT_BANKS) session.game[bank.name] = Array(bank.size).fill(0);
    session.game[field.name][offset] = value;
    const expected = Object.fromEntries(CHECKPOINT_BANKS.map(b => [b.name, [...session.game[b.name]]]));
    saves.saveGame(memory, saves.QUICK_SLOT, session);
    const restored = saves.loadGame(memory, saves.QUICK_SLOT, context).session;
    bankCheck(expected, Object.fromEntries(CHECKPOINT_BANKS.map(b => [b.name, fixedBank(restored.game[b.name], b.size)])), { bank: field.name, offset, value });
    memory.writes.length = 0;
  }
  const inventory = check('checkpoint-compact-inventory', '15 slot positions x100 port-accepted byte types0..99 including non-corpus values plus empty; not earned item combinations');
  for (const slot of [-1, ...Array.from({ length: 15 }, (_, i) => i)]) for (let type = 0; type < (slot < 0 ? 1 : 100); type += 1) {
    const expected = slot < 0 ? [] : Array(15).fill(0); if (slot >= 0) expected[slot] = type; session.game.itemSlots = [...expected];
    saves.saveGame(memory, saves.QUICK_SLOT, session);
    inventory(expected, saves.loadGame(memory, saves.QUICK_SLOT, context).session.game.itemSlots, { slot, type }); memory.writes.length = 0;
  }
  const boundary = check('checkpoint-playtime-save-load', '2001 milliseconds around cap plus ordinary and64-bit-high-word samples; supplied counters, not100-hour play');
  const times = [...new Set([0, 1, 999, 1000, 123456, ...Array.from({ length: 2001 }, (_, i) => c.cap - 1000 + i), 2 ** 32 - 1, 2 ** 32, 2 ** 40, Number.MAX_SAFE_INTEGER])];
  for (const playtimeMs of times) {
    const out = saves.saveGame(memory, saves.QUICK_SLOT, session, { playtimeMs, timerRemainingMs: 12345 });
    const restored = saves.loadGame(memory, saves.QUICK_SLOT, context);
    const raw = nativeClockRecord(12345, playtimeMs), expected = Number(raw.readBigInt64LE(8));
    boundary({ saved: expected, loaded: expected, timer: 12345 }, { saved: out.envelope.playtimeMs, loaded: restored.playtimeMs, timer: restored.timerRemainingMs }, { playtimeMs }); memory.writes.length = 0;
  }
  const hostTime = check('actual-save-host-playtime', '24 actual Quick/Quit save owners and actual load/swap: supplied clock/counter and presentation receipts; no raster or original route claim');
  const protocol = check('actual-save-host-protocol-controls', 'Same24 contexts: no pre-receipt write, one shared-slot write, held clock, done acknowledgement, fresh paused load');
  for (const mode of ['quick', 'quit']) for (const running of [false, true]) for (const playtime of [0, 123456, c.cap - 1, c.cap, c.cap + 1, 2 ** 32 + 17]) {
    const h = createCheckpointHost(host, modules, { mode, running, playtime }), initial = h.snapshot(), task = h.begin();
    const pending = h.snapshot(), writesBefore = h.storage.writes.length;
    h.advance(2500); h.paint(); await h.wake(); await task;
    const saved = h.snapshot(); assert.equal(h.storage.writes.length, 1);
    const write = h.storage.writes[0], payload = JSON.parse(write.value);
    const earlyAck = mode === 'quick' ? h.leave() : false;
    h.advance(9000); const held = h.snapshot(); h.paint(); assert.equal(h.leave(), true);
    const acknowledged = h.snapshot(), loaded = h.load(), expect = nativeSavedPlaytime(playtime, c.cap);
    hostTime({ saved: expect, live: expect, loaded: expect }, { saved: payload.playtimeMs, live: saved.playtime, loaded: loaded.playtime }, { mode, running, playtime });
    protocol({ writesBefore: 0, key: saves.slotKey(saves.QUICK_SLOT), phase: mode === 'quick' ? 1 : 'save-done', earlyAck: false,
      savedRemaining: 1500, heldUnchanged: true, loadedPaused: true, loadedRemaining: 1500, freshRequest: true, map: 110 },
    { writesBefore, key: write.key, phase: mode === 'quick' ? saved.phase : saved.notice, earlyAck,
      savedRemaining: payload.checkpoint.timerRemainingMs, heldUnchanged: JSON.stringify(saved) === JSON.stringify(held),
      loadedPaused: !loaded.timer.running, loadedRemaining: loaded.timer.remainingMs, freshRequest: loaded.request !== acknowledged.request, map: loaded.map }, { mode, running, playtime });
    routes.push({ mode, running, suppliedPlaytime: playtime, initial, pending, saved, held, acknowledged, loaded,
      native: { savedPlaytime: expect, ramPlaytime: expect, clockBytes: nativeClockRecord(1500, playtime).toString('hex') },
      stored: { key: write.key, playtime: payload.playtimeMs, checkpoint: payload.checkpoint, mapTitle: payload.mapTitle }, events: h.events });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((p, i) => sha(readFileSync(p)) === toolHashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 1, audit_kind: 'controlled-checkpoint-banks-and-actual-save-load-clock-owners',
    status: !sealed ? 'INCOMPLETE' : checks.some(c => c.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_save_profile_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, native_sha256: c.native.sha256, reviewed_native: c.reviewed,
    native_playtime_cap: c.cap, native_bank_bindings: c.bankBindings, host_sha256: host.hashes_lf, tool_sha256: Object.fromEntries(files.map((p, i) => [p, toolHashes[i]])),
    checks, routes, cases: checks.reduce((n, c) => n + c.cases, 0), mismatches: checks.reduce((n, c) => n + c.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['Controlled synthetic empty maps and injected bank/item/counter/clock values, not original story or100-hour normal gameplay',
      'Byte-wise native bank domains, not every combination, NPC packed addressing, all entry-script mutations, profile/options or corruption behavior',
      'Plaintext field projections around native serialization/decryption, not native DES/filesystem execution or binary-file/JSON format equivalence',
      'Actual save/load owners over supplied paint receipts and menu adapter doubles; no raster, physical input, browser storage or native device timing',
      'Native reference models reviewed serialization and nonnegative safe integer ms only, not ARM CPU or negative/corrupt64-bit record execution',
      'Web envelope timestamps and diagnostic status-only notices are not in-canvas native differences; title preview/time display and ranking are unverified',
      'Other packs and full game coverage remain incomplete'] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-checkpoint-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runCheckpointAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
