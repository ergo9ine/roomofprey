#!/usr/bin/env node

// Real menu/host return paths, independent native caller/selection proof.
// No browser, network, OS storage, hardware audio or original CPU execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import {
  createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources,
} from './rop1-audio-fast-audit.mjs';
import { checkpointContext, checkpointMemory } from './rop1-checkpoint-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const HOST_NAMES = Object.freeze(['openSecondary', 'closeSecondary', 'secondaryKeyCode', 'secondaryKey',
  'runSecondaryEffect', 'secondaryQuitAction', 'secondaryCloseReason', 'resolveSecondaryReturn', 'secondaryCancel',
  'secondaryOptionsCommit', 'stopBgmPlayback', 'commitOptionsTransaction', 'currentProfileSafe', 'currentProfile',
  'unionEndingBytes', 'liveVmEndingBytes', 'sanitizeOptionValues', 'applyOptionsLive', 'setBgmEnabled', 'isOptionsAudioHeld',
  'unlockAudio', 'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'syncTitleDestinationMusic',
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'createAudioGuard', 'openNativeMenu', 'commitNativeMenuOpen',
  'gameStep', 'processEffects', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs', 'dialogueKeyOf', 'quitMenuSave',
  // The queued menu key lives on the room's NativeCursorInput owner (731b6076) and the Process
  // reaches the native map-BGM service and the quicksave admission gate before KeyProcess
  // (26d8ddcc, 543ce62e). Real functions, extracted; the audio owner above is the real one too.
  'currentNativeCursorOwner', 'nativeMapBgmKey', 'serviceNativeMapBgm', 'pendingQuickSaveIsCurrent',
  // Process-owner gates read before the menu key: title-return ownership and the playtime touch clock.
  'nativeTitleReturnOwnsInput', 'gameTouchClock',
  // The Pack1 title's input owners (suspension by the loader4 dismiss/Continue reservation): real, inert while none is pending.
  'nativeTitleDismissOwnsInput', 'nativeTitleContinueOwnsInput']);

export function readMenuReturnContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  const literal = at => { const w = word(at); assert.equal((w >>> 16) & 15, 15); assert.ok(w & 0x800000); return word(at + 8 + (w & 4095)); };
  const got = 0x5b81c + 8 + literal(0x5b810); assert.equal(got, 0x766b0);
  assert.equal(0x49b7c + 8 + literal(0x49b70), got);
  assert.equal(literal(0x5b824), 0x33c); assert.equal(literal(0x49b74), 0xa6c);
  const quitAddress = word(got + 0x33c), helpAddress = word(got + 0xa6c);
  assert.equal(quitAddress, 0x8bc08); assert.equal(helpAddress, 0x8f990); assert.notEqual(quitAddress, helpAddress);
  assert.equal(literal(0x5b828), 0x7bc);
  const quitStateAddress = word(got + 0x7bc);
  assert.equal(quitStateAddress, 0x90ed1); assert.notEqual(quitStateAddress, quitAddress + 3);
  for (const [at, expected] of [[0x5b820, 0x1a00001b], [0x51514, 0xe5c0c003], [0x4a150, 0xe3a00000],
    [0x51f24, 0xe3a00008], [0x5b9d0, 0xe3a03003], [0x5b9d4, 0xe3a0101d], [0x5b9d8, 0xe3a02050]]) {
    assert.equal(word(at), expected, `Reviewed menu instruction @${at.toString(16)}`);
  }
  const branch = (at, target) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const p of [[0x5b978, 0x5b9c0], [0x5b9c4, 0x49b6c], [0x4a154, 0x5b80c],
    [0x5b8a8, 0x5152c], [0x5153c, 0x51508], [0x5b848, 0x51554], [0x49b94, 0x5152c],
    [0x5a930, 0x5c62c], [0x5c630, 0x5c5e4], [0x5c638, 0x5c568],
    [0x5b180, 0x5b31c], [0x5b1ac, 0x5b31c], [0x5b294, 0x5b31c], [0x5b348, 0x51ee4],
    [0x51f28, 0x5c9d0], [0x51f30, 0x5c76c], [0x5c9d0, 0x5c8f4], [0x5c784, 0x5c6c4],
    [0x5b9e4, 0x516d8], [0x5b90c, 0x3be64], [0x5b9cc, 0x3b140]]) branch(...p);
  const spans = [[0x5b958, 196], [0x49b6c, 160], [0x499c8, 420], [0x4a0dc, 236], [0x5b80c, 200],
    [0x51508, 64], [0x51554, 16], [0x5a908, 160], [0x5b160, 528], [0x51ee4, 112],
    [0x5c62c, 16], [0x5c568, 56], [0x5c5e4, 72], [0x5c8f4, 220], [0x5c9d0, 4],
    [0x5c76c, 36], [0x5c6c4, 168], [0x5b8d4, 96], [got + 0x33c, 4], [got + 0xa6c, 4], [got + 0x7bc, 4]];
  return { native, quitAddress, helpAddress, quitStateAddress,
    reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}
export function nativeQuitInstall(selection, reset) {
  assert.ok(Number.isInteger(selection) && selection >= 0 && selection < 4);
  assert.equal(typeof reset, 'boolean'); return reset ? 0 : selection;
}
export function nativeHelpClose(phase, retainedQuitSelection, key) {
  assert.ok(['ingame', 'nogame'].includes(phase)); assert.ok([-5, 53, -16].includes(key));
  return phase === 'ingame' ? { destination: 'quit', selection: nativeQuitInstall(retainedQuitSelection, false) }
    : { destination: 'title-main', selection: null };
}

export function createMenuReturnHost(host, modules, { muted = false, phase = 'ingame', snapshot = null } = {}) {
  const { core, nativeMenu: outer, profile: profiles, assets, saves } = modules;
  const players = [], events = [], storage = checkpointMemory();
  const session = new core.GameSession(checkpointContext()); session.enterMap(110);
  // Initial empty-room setup is outside the menu replay; no pending VM work
  // is silently discarded by a subsequent Process or supplied paint double.
  events.push({ type: 'fixture-initial-effects', effects: plain(session.drainEffects()) });
  let now = 1000000;
  if (snapshot) session.snapshot = () => plain(snapshot); // Explicit counterfactual gate input, not a reached VM state.
  const profile = profiles.storeProfile(storage, { format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 0, 0], endings: [0, 0, 0] });
  storage.writes.length = 0;
  const ctx = createRop1AuditContext({
    session: phase === 'nogame' ? null : session, profile, storage, localStorage: storage, catalogs: {},
    nativeMenu: outer.createNativeMenu(), manifest: modules.manifest, bgmAudio: assets.bgmAudio, GAME_PACK: { id: 1, audio: null },
    secondary: null, secondaryMount: null, secondaryMountSig: null, titleMount: null,
    titleMenu: { state: { view: 'main' } }, lastTitleSuspended: false, screen: phase === 'nogame' ? 'title' : 'game',
    request: 1, gate: { issue: () => 1, isCurrent: n => n === 1 }, muted, bgmEnabled: true, sfxEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, lastSnap: null, lastPanelSig: null,
    GAME_TICK_MS: 55, gameTickMs: 55, lastTick: 0, textRevealMode: 'basic',
    mg: null, halt: false, paused: false, quitSaveGen: 0, saveProbe: false, QUICK_SLOT: saves.QUICK_SLOT,
    timerRun: { running: true, endsAt: now + 60000, remainingMs: 60000, minutes: 1 },
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null, choiceOwner: null,
    // Room Process owner state (fresh run: no cursor owner yet, no quicksave reserved/open, playtime running).
    nativeCursorOwner: null, pendingNativeQuickSave: null, quickSaveState: null, retainedNativePlaytimePaused: false, pendingNativeTitleReturn: null, pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null, consumeNativeChoicePoint: () => {},
    Date: { now: () => now }, performance: { now: () => now }, gameTouchClock: () => now, gameFrame: 0, lastMapId: session.mapId, lastDialogueKey: null,
    pageIndex: 0, revealShown: 0, pagesCache: { key: null, pages: [] }, INSPECT: false,
    portraits: { reset() {} }, syncPlacedBank: () => {}, trackKeyFor: () => null, mapTitleText: () => null,
    frameErrorOwnsGameplay: () => false, pauseWithBoundary: error => { throw error; },
    renderGame: () => events.push({ type: 'supplied-render', frame: ctx.gameFrame, menu: ctx.nativeMenu.isOpen() }),
    menuRepaintWanted: null, armedCombineSlot: null, transferDraft: null,
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    syncChoiceOwner: () => ({ session, id: session.snapshot().select?.id }),
    resetOverviewPresentation: () => {}, ensureSecondaryLayer: () => null, focusTitleSelection: () => {}, focusSecondaryLeaf: () => {},
    syncChrome: () => {}, requestMenuPaint: () => {}, requestTitlePaint: () => {}, installFirstGestureHooks: () => {},
    notify: text => events.push({ type: 'notice', text }),
    reportError: e => { throw e; },
    ports: { createPlayer(src) {
      const p = { originalSrc: src, src, currentTime: 37, playCalls: 0, playTimes: [], pauseCalls: 0,
        play() { this.playCalls++; this.playTimes.push(this.currentTime); }, pause() { this.pauseCalls++; }, removeAttribute(k) { if (k === 'src') this.src = ''; }, load() {} };
      players.push(p); return p;
    } },
  }, host?.hostModules ?? null);
  const pause = ctx.pauseTimer;
  ctx.pauseTimer = () => {
    if (ctx.saveProbe) throw new Error('AUDIT_SAVE_PASSED_ELIGIBILITY');
    events.push({ type: 'pauseTimer' }); return pause();
  };
  // quitMenuSave calls the lane-local pauseTimer before its lane calls. The
  // requestMenuPaint boundary therefore catches the exact post-eligibility
  // transition even when pauseTimer stays lane-local.
  const requestMenuPaint = ctx.requestMenuPaint;
  ctx.requestMenuPaint = token => {
    if (ctx.saveProbe) throw new Error('AUDIT_SAVE_PASSED_ELIGIBILITY');
    return requestMenuPaint(token);
  };
  const processEffects = ctx.processEffects;
  ctx.processEffects = (effects, token) => {
    // Item/character selections are genuine prior menu outputs. Preserve and
    // deliver them through the shipped dispatcher, not a no-op drain. Anything
    // outside this controlled room/menu scope must fail rather than disappear.
    assert.ok(effects.every(e => ['useItem', 'useChar', 'cursorType', 'useClear'].includes(e?.type)),
      'Only controlled menu selection effects are in scope');
    events.push({ type: 'process-effects', effects: plain(effects) });
    return processEffects(effects, token);
  };
  return { ctx, session, players, events, storage, audio: () => plain(ctx.audioOwner.snapshot()),
    // Explicit due-Process delivery, not a RAF/input replay or pixel proof.
    process: () => { now += ctx.gameTickMs; ctx.gameStep(ctx.request); },
    playerRows: () => players.map(p => ({ src: p.src, originalSrc: p.originalSrc, time: p.currentTime,
      plays: p.playCalls, playTimes: [...p.playTimes], pauses: p.pauseCalls })) };
}
/** Ordinary Pack1 input must be consumed by the shipped Process before confirm. */
export function openMenuThroughProcess(h, tab = 0, options = {}) {
  const c = h.ctx, before = c.nativeMenu.isOpen(), accepted = c.openNativeMenu(tab, options);
  if (!accepted) return false;
  if (!before && !c.nativeMenu.isOpen()) {
    assert.equal(c.pendingNativeMenuOpen?.session, c.session, 'A real queued menu owner is required');
    assert.equal(c.pendingNativeMenuOpen.timer, c.timerRun);
    h.process();
    assert.equal(c.pendingNativeMenuOpen, null, 'The shipped Process consumes the queued input');
  }
  assert.equal(c.nativeMenu.isOpen(), true, 'Do not confirm a merely accepted pending menu');
  return true;
}
export function replayHelpReturn(host, modules, { topic, page, close = 'confirm', phase = 'ingame' }) {
  const h = createMenuReturnHost(host, modules, { phase }), c = h.ctx;
  if (phase === 'ingame') {
    assert.equal(openMenuThroughProcess(h, 4), true); assert.equal(c.nativeMenu.confirm().effect, 'open-saves-fallback');
    assert.equal(c.openSecondary('quit', { phase, returnTo: { type: 'overview' } }), true);
    c.secondaryKey('down'); c.secondaryKey('down'); assert.equal(c.secondary.leaf.selectedIndex, 2);
    c.secondaryKey('confirm');
  } else assert.equal(c.openSecondary('help', { phase, returnTo: { type: 'title-main' } }), true);
  assert.equal(c.secondary.kind, 'help');
  for (let t = 0; t < topic; t++) c.secondaryKey('right');
  c.secondary.leaf = modules.secondary.helpRenderCached(c.secondary.leaf);
  for (let p = 1; p < page; p++) c.secondaryKey('down');
  assert.equal(c.secondary.leaf.topic, topic); assert.equal(c.secondary.leaf.page, page);
  const before = plain({ topic, page, returnTo: c.secondary.returnTo });
  if (close === 'host-cancel') c.secondaryCancel(); else c.secondaryKey(close);
  const actual = c.secondary ? { destination: c.secondary.kind, selection: c.secondary.leaf.selectedIndex }
    : { destination: c.screen === 'title' ? 'title-main' : 'overview', selection: null };
  const expected = nativeHelpClose(phase, 2, close === 'confirm' ? 53 : -16);
  const next = c.secondary?.kind === 'quit' ? modules.secondary.quitKey(c.secondary.leaf, 5).effect : null;
  return { input: { phase, topic, page, close }, before, expected, actual, equal: same(expected, actual), next_confirm_effect: plain(next), notices: h.events };
}
export function replayTitleOptions(host, modules, { volume, bgmOff, warm, muted, close = 'confirm', failStorage = false }) {
  const h = createMenuReturnHost(host, modules, { phase: 'nogame', muted }), c = h.ctx;
  if (warm) { c.ensureTrack('bgm:8', 1); if (h.players.length) h.players.at(-1).currentTime = 37; }
  const before = h.playerRows();
  assert.equal(c.openSecondary('options', { phase: 'nogame', returnTo: { type: 'title-main' } }), true);
  const entry = h.audio(), entryPlayers = h.playerRows(); c.unlockAudio(); const during = h.audio(), duringPlayers = h.playerRows();
  c.secondary.leaf = modules.secondary.restampState(modules.secondary.createOptionsMenu({ options: [volume, bgmOff, 0, 0, 0],
    endings: [0, 0, 0], phase: 'nogame' }), c.secondary.owner); // Controlled pending option values, not a navigation trace.
  if (failStorage) h.storage.setItem = () => { throw new Error('controlled storage failure'); };
  if (close === 'host-cancel') c.secondaryCancel(); else c.secondaryKey(close);
  const after = h.playerRows(), keptLiveClip = before.length > 0;
  const shouldStart = !muted && bgmOff === 0 && !failStorage && !keptLiveClip;
  const expected = { releasedAtEntry: !keptLiveClip, noPlayerCreatedOnEntry: true, noGestureRestartInside: !keptLiveClip,
    activeKind: null, newPlayersOnClose: shouldStart ? 1 : 0, freshStartAtZero: true };
  const released = before.length === 0 || entryPlayers.slice(0, before.length).every(p => p.src === '' && p.pauses > 0);
  const newPlayers = after.slice(duringPlayers.length);
  const actual = { releasedAtEntry: released && entry.bgmKey === 'stop', noPlayerCreatedOnEntry: entryPlayers.length === before.length,
    noGestureRestartInside: during.bgmKey === 'stop' && same(duringPlayers, entryPlayers),
    activeKind: c.secondary?.kind ?? null, newPlayersOnClose: newPlayers.length,
    freshStartAtZero: newPlayers.every(p => p.time === 0 && p.plays === 1 && same(p.playTimes, [0])) };
  return { input: { volume, bgmOff, warm, muted, close, failStorage }, expected, actual, equal: same(expected, actual),
    before, entry: entryPlayers, during: duringPlayers, after, storage_writes: h.storage.writes.length, notices: h.events };
}
export async function probeQuitSaveGate(host, modules, snapshot) {
  const h = createMenuReturnHost(host, modules, { snapshot }), c = h.ctx;
  const opened = openMenuThroughProcess(h, 4), result = { input: snapshot, opened, choiceRef: c.nativeMenu.snapshot().choiceRef,
    outerEffect: null, quitOpened: false, saveEligibility: modules.saves.canSaveAt(snapshot), saveEntry: 'not-reached', notices: h.events };
  if (!opened) return result;
  c.nativeMenu.touchTab(4); const effect = c.nativeMenu.confirm().effect; result.outerEffect = effect;
  if (effect !== 'open-saves-fallback') return result;
  result.quitOpened = c.openSecondary('quit', { phase: 'ingame', returnTo: { type: 'overview' } });
  if (!result.quitOpened) return result;
  c.saveProbe = true;
  try { await c.quitMenuSave(); result.saveEntry = 'refused-before-saving'; }
  catch (e) { if (e.message !== 'AUDIT_SAVE_PASSED_ELIGIBILITY') throw e; result.saveEntry = 'passed-eligibility-boundary'; }
  assert.equal(h.storage.writes.length, 0, 'No checkpoint writes in gate-only probe');
  return result;
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function loadMenuModules(root) {
  const keys = ['core', 'secondary', 'nativeMenu', 'profile', 'assets', 'actions', 'choice', 'saves'];
  const modules = Object.fromEntries(await Promise.all(['src/packs/rop1/application/vm.js', 'src/packs/rop1/presentation/ui/native-secondary-menu.js', 'src/packs/rop1/presentation/ui/native-menu.js',
    'src/storage/profile.js', 'src/resources/assets.js', 'src/packs/rop1/application/player-actions.js', 'src/packs/rop1/domain/native-choice-state.js', 'src/packs/rop1/application/saves.js']
    .map(async (f, i) => [keys[i], await import(pathToFileURL(resolve(root, f)).href)])));
  modules.manifest = modules.assets.loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')), { base: '/' });
  assert.ok(modules.assets.bgmAudio(modules.manifest, 8)); return modules;
}
export async function runMenuReturnAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop1-checkpoint-fast-audit.mjs', 'rop1-audio-fast-audit.mjs',
    'rop1-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map(f => resolve(HERE, f))], hashes = files.map(f => sha(readFileSync(f)));
  const proof = readMenuReturnContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const modules = await loadMenuModules(root), hostModules = await loadRop1AuditHostModules(root);
  const host = { ...extractHostFunctions(readRop1HostSources(root), HOST_NAMES), root, hostModules };
  const help = [], helpPageCounts = [];
  for (let topic = 0; topic < 8; topic++) {
    const pages = modules.secondary.createHelpMenu({ topic }).pageCount; helpPageCounts.push(pages);
    for (let page = 1; page <= pages; page++) for (const phase of ['ingame', 'nogame']) for (const close of ['confirm', 'cancel', 'host-cancel']) {
      help.push(replayHelpReturn(host, modules, { topic, page, phase, close }));
    }
  }
  const options = [];
  for (let volume = 0; volume <= 5; volume++) for (const bgmOff of [0, 1]) for (const warm of [false, true]) for (const muted of [false, true]) {
    for (const close of ['confirm', 'cancel', 'host-cancel']) options.push(replayTitleOptions(host, modules, { volume, bgmOff, warm, muted, close }));
  }
  for (const close of ['confirm', 'cancel', 'host-cancel']) options.push(replayTitleOptions(host, modules,
    { volume: 4, bgmOff: 0, warm: true, muted: false, close, failStorage: true }));
  const gates = [];
  for (const error of [null, { message: 'controlled error' }]) for (const wait of [null, 'dialogue', 'select', 'delay']) {
    for (const queue of [[], [{ id: 0, pc: 0 }]]) for (const pendingMapId of [null, 4]) for (const pendingRequest of [null, { type: 'controlled handoff' }]) {
      gates.push(await probeQuitSaveGate(host, modules, { error, wait, queue, pendingMapId, pendingRequest,
        select: wait === 'select' ? { id: 'controlled-select', confirmed: false } : null }));
    }
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  const summary = { help_cases: help.length, help_mismatches: help.filter(r => !r.equal).length,
    options_cases: options.length, options_mismatches: options.filter(r => !r.equal).length,
    gate_cases: gates.length, gate_menu_refused: gates.filter(r => !r.opened).length,
    gate_reference_without_quit: gates.filter(r => r.opened && !r.quitOpened).length,
    gate_quit_save_refused: gates.filter(r => r.saveEntry === 'refused-before-saving').length,
    gate_save_boundary_passed: gates.filter(r => r.saveEntry === 'passed-eligibility-boundary').length };
  return { schema_version: 1, pack: 1, audit_kind: 'help-return-title-options-and-quit-save-entry',
    status: !sealed ? 'INCOMPLETE' : summary.help_mismatches || summary.options_mismatches ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), native_sha256: proof.native.sha256,
    reviewed_native: proof.reviewed, native_menu_addresses: { quit: proof.quitAddress, help: proof.helpAddress, quitState: proof.quitStateAddress },
    host_function_lf_sha256: host.hashes_lf, summary, help_web_page_counts: helpPageCounts, help, options, save_entry_gates: gates,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Native caller/selection and audio release-load-play rules, not original CPU execution or hardware audio/waveform',
      'Actual app helpers including queued menu gameStep and timer transitions; secondary/native-menu controllers, player actions and profile storage code; layers, focus, chrome, clock and paints are doubles',
      'Help page counts/text come from current web content, not independent native pagination or resource-text parity',
      'Game starts at controlled empty map110 for menu ownership; no fresh-play route or acquired data is certified',
      'Options pending values are controlled vectors; close handlers and storage/audio owners execute, but every navigation/preview/FPS path is not audited',
      'Muted and failed-storage controls are host adaptations, not native failure-policy or autoplay proof',
      'Save probes inject counterfactual snapshots; pending-handoff/map idle states are not certified reachable',
      'Save stops immediately after eligibility, before pause/popup/real write; no save-progress display or checkpoint format comparison here',
      'No ranking service, ads, title startup/rendering, remaining menu candidates, whole pack or all-four-pack completion claim'] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; if (!['--root', '--output'].includes(flag) || seen.has(flag) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-menu-return-fast-audit.mjs [--root path] [--output new-file.json]');
    seen.add(flag); const value = resolve(args[++i]); if (flag === '--root') root = value; else output = value;
  }
  if (output && existsSync(output)) throw new Error(`EEXIST: evidence is not overwritten: ${output}`);
  const r = await runMenuReturnAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
