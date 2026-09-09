#!/usr/bin/env node

// Selection/lifecycle host seams, not native CPU execution or audible playback.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { parse } from 'espree';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';

const TOOL_ROOT = dirname(fileURLToPath(import.meta.url));
const NATIVE_PATH = '.analysis/rop4/native/libroomofprey1.arm32';
const AUDITED_ROOTS = new Set();
const sha = (value) => createHash('sha256').update(value).digest('hex');
const HOST_NAMES = [
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'createAudioGuard',
  'trackKeyFor', 'ensureTrack', 'stopBgmPlayback', 'processEffects', 'gameStep',
  'syncPlacedBank', 'dialogueKeyOf', 'tickDialogueReveal',
  // Native map-BGM service/selection added to the Process (26d8ddcc, 543ce62e):
  // gameStep -> serviceNativeMapBgm -> audioOwner.serviceNativeBgm, and
  // processEffects(mapEnter) -> nativeMapBgmKey. They ARE the audio selection under
  // audit, so they are extracted, never stubbed. pendingQuickSaveIsCurrent is
  // gameStep's first (null-owner) quicksave gate and is real as well.
  'nativeMapBgmKey', 'serviceNativeMapBgm', 'pendingQuickSaveIsCurrent',
];

function validId(id) {
  if (!Number.isInteger(id) || id < 0 || id > 8) throw new RangeError('Reviewed BGM IDs are 0..8');
}

export function nativeMapTrack(header, command = null) {
  validId(header);
  // loadResource 0x5061c..0x5062c overwrites _bgmIdx from byte zero.
  // Entry condition 1 can overwrite it before onMsgMapEvent 0x397e8.
  if (command !== null) {
    validId(command.id);
    if (![0, 1].includes(command.enabled)) throw new RangeError('Reviewed enabled flags are 0 or 1');
    return command.enabled ? `bgm:${command.id}` : 'stop';
  }
  return `bgm:${header}`;
}

export function extractHostFunctions(source, names = HOST_NAMES) {
  const wanted = new Set(names), found = new Map();
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  for (const entry of ast.body) {
    const node = entry.type === 'ExportNamedDeclaration' ? entry.declaration : entry;
    if (node?.type !== 'FunctionDeclaration' || !wanted.has(node.id.name)) continue;
    if (found.has(node.id.name)) throw new Error(`Duplicate host function ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`Missing host function ${name}; review the seam again`);
  return {
    source: [...found.values()].join('\n'),
    hashes: Object.fromEntries([...found].map(([name, body]) => [name, sha(body)])),
    hashes_lf: Object.fromEntries([...found].map(([name, body]) => [name, sha(body.replace(/\r\n/g, '\n'))])),
  };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(TOOL_ROOT, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  }));
}

function commandHex(id, enabled = 1) {
  return Buffer.from([253, id, enabled]).toString('hex');
}

function fixtureMap(id, musicId, entry = '', event = '') {
  return {
    id, musicId, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: entry }, { id: 1, hex: event }] },
    functions: { chunks: [] }, strings: { entries: [] },
  };
}

function hostSandbox(host, session, manifest, assets, actions) {
  const players = [], notices = [];
  const ctx = {
    session, manifest, bgmAudio: assets.bgmAudio, GAME_PACK: { id: 1, audio: null },
    isRoomIdle: actions.isRoomIdle,
    gate: { isCurrent: (token) => token === 1 }, muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null,
    createPlayer(src) {
      const player = {
        originalSrc: src, src, currentTime: 37, playCalls: 0, pauseCalls: 0,
        play() { this.playCalls += 1; }, pause() { this.pauseCalls += 1; },
        removeAttribute(name) { if (name === 'src') this.src = ''; }, load() {},
      };
      players.push(player);
      return player;
    },
    notify: (message) => notices.push(message), installFirstGestureHooks() {},
    // No audio-selection function or GameSession method is stubbed. These
    // collaborators are inert display/time/gesture I/O outside this seam.
    timerRun: { running: true, remainingMs: 0 }, mg: null, paused: false,
    placedSprites: { reset() {} }, portraits: { reset() {} },
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null,
    useCursorArmed: false, timerExpired: false, lastPlacedMapId: null,
    lastSnap: null, lastDialogueKey: null, lastMapId: null, gameFrame: 0,
    pageIndex: 0, revealShown: 0, mapTitleText: () => null, renderGame() {},
    pauseWithBoundary(error) { throw error; },
    // Room Process owner state that gameStep reads before reaching the BGM service
    // (the Pack1 live-run defaults: screen 'game', no menu/minimap/quicksave/frame-error
    // owner, no pending admitted input, nothing paused or halted, playtime running).
    // Inert values only: no collaborator is replaced and no selection logic is stubbed.
    request: 1, screen: 'game', halt: false, secondary: null, miniLoaderOwner: null, choiceOwner: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    retainedNativePlaytimePaused: false, consumeNativeChoicePoint() {},
  };
  vm.createContext(ctx);
  vm.runInContext(host.source, ctx);
  ctx.audioOwner = ctx.createAudioOwner({ createPlayer: ctx.createPlayer, isBlocked: () => false });
  const step = () => {
    ctx.gameStep(1); // Actual tick -> drainEffects -> snapshot -> ensureTrack.
    assert.equal(session.snapshot().error, null);
    return ctx.audioOwner.snapshot().bgmKey;
  };
  return { ctx, players, notices, step };
}

export async function runFastAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (AUDITED_ROOTS.has(root)) throw new Error('Use a fresh process for each audit of the same root; ESM modules are cached');
  const started = performance.now();
  const toolFiles = [fileURLToPath(import.meta.url), resolve(TOOL_ROOT, 'source-fingerprint.mjs'), resolve(TOOL_ROOT, 'rop1-minigame-fast-audit.mjs')];
  const toolBefore = toolFiles.map((file) => sha(readFileSync(file)));
  const before = measureSource ? fingerprint(root) : null;
  const native = readReviewedNative(readFileSync(resolve(root, NATIVE_PATH)));
  AUDITED_ROOTS.add(root);
  const [core, assets, actions, decoder] = await Promise.all([
    'src/game/vm.js', 'src/resources/assets.js', 'src/game/player-actions.js', 'src/game/script.js',
  ].map((file) => import(pathToFileURL(resolve(root, file)).href)));
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'));
  const manifest = assets.loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')), { base: '/' });
  for (let id = 0; id <= 8; id += 1) assert.ok(assets.bgmAudio(manifest, id), `Missing BGM ${id}`);
  // Reviewed GOT entries distinguish map selection from the two sound-owner
  // globals. Mistaking _iBgIdx for _currentBgmClipIdx creates a false positive
  // for the options-return path (see the accompanying direct audit report).
  assert.equal(native.read(0x769c4, 4).readUInt32LE(), 0x8b9e9); // _bgmIdx
  assert.equal(native.read(0x76f98, 4).readUInt32LE(), 0x90fd4); // _iBgIdx
  assert.equal(native.read(0x77120, 4).readUInt32LE(), 0x8708a); // _currentBgmClipIdx

  const fresh = (maps) => new core.GameSession({ mapsJson: { maps }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } });
  const makeHost = (maps) => {
    const session = fresh(maps);
    return { session, ...hostSandbox(host, session, manifest, assets, actions) };
  };
  const checks = [];
  const check = (id, scope, nativeEvidence) => {
    const row = { id, scope, native_evidence: nativeEvidence, cases: 0, mismatches: 0, examples: [] };
    checks.push(row);
    return (expected, actual, input, detail = {}) => {
      row.cases += 1;
      if (expected !== actual) {
        row.mismatches += 1;
        if (row.examples.length < 3) row.examples.push({ input, expected, actual, ...detail });
      }
    };
  };
  const headerCheck = check('map-header-selection', '9 headers x 10 prior owners (no track, or 0..8); synthetic no-command destination', 'loadResource 0x5061c..0x5062c; onMsgMapEvent 0x397c4..0x39814');
  for (let header = 0; header <= 8; header += 1) {
    for (const prior of [null, 0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      const h = makeHost([fixtureMap(0, prior ?? 0, prior === null ? '' : commandHex(prior)), fixtureMap(1, header)]);
      if (prior !== null) { h.session.loadMap(0); h.step(); }
      h.session.loadMap(1);
      headerCheck(nativeMapTrack(header), h.step(), { header, prior });
    }
  }
  const entryCheck = check('entry-condition-selection-control', '9 headers x 9 condition IDs x enabled 0/1; synthetic immediate entry condition', 'onMsgMapEvent calls checkAndDoEvent before reading _bgmIdx; condition 1 0x38d7c..0x38db4');
  for (let header = 0; header <= 8; header += 1) {
    for (let id = 0; id <= 8; id += 1) for (const enabled of [0, 1]) {
      const h = makeHost([fixtureMap(0, header, commandHex(id, enabled))]);
      h.session.loadMap(0);
      entryCheck(nativeMapTrack(header, { id, enabled }), h.step(), { header, id, enabled });
    }
  }
  const midCheck = check('mid-room-condition-selection', '9 active IDs x 9 condition IDs x enabled 0/1; ordinary idle event, no map load or release', 'condition 1 only stores _bgmIdx at 0x38db0; GameFrame_Process 0x3dd94 uses CheckAndPlayBGM/_currentBgmClipIdx, not _bgmIdx');
  for (let prior = 0; prior <= 8; prior += 1) {
    for (let id = 0; id <= 8; id += 1) for (const enabled of [0, 1]) {
      const h = makeHost([fixtureMap(0, prior, commandHex(prior), commandHex(id, enabled))]);
      h.session.loadMap(0);
      h.step();
      h.session.dispatchEvent(1, 1); // Side-effect-only chunk legitimately returns false (no queued function).
      const actual = h.step();
      midCheck(`bgm:${prior}`, actual, { prior, id, enabled }, { vm_bgm: h.session.snapshot().bgm, pending: h.ctx.pendingScriptBgm });
    }
  }
  const optionsCheck = check('options-return-eventual-restart-control', '9 active IDs; actual stopBgmPlayback then normal gameStep; not full menu input routing or native tick timing', '0x5a930 release; 0x3dbc4 SetFirstDraw; 0x3ddb0 SM_PlayBg reads _iBgIdx; 0x5ca8c reloads _currentBgmClipIdx when clip absent');
  for (let prior = 0; prior <= 8; prior += 1) {
    const h = makeHost([fixtureMap(0, prior, commandHex(prior))]);
    h.session.loadMap(0); h.step();
    h.ctx.stopBgmPlayback();
    assert.equal(h.ctx.audioOwner.snapshot().bgmKey, 'stop');
    const actual = h.step();
    optionsCheck(`bgm:${prior}`, actual, { prior });
    assert.equal(h.players.length, 2);
    assert.equal(h.players[1].currentTime, 0);
    assert.equal(h.players[1].playCalls, 1);
  }

  const maps = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8')).maps;
  const census = { maps: maps.length, header_histogram: {}, condition_chunks: 0, bgm_sites: [], note: 'Static census only; not playable-route coverage' };
  for (const map of maps) {
    census.header_histogram[map.musicId] = (census.header_histogram[map.musicId] ?? 0) + 1;
    for (const chunk of map.conditions.chunks) {
      census.condition_chunks += 1;
      const { nodes } = decoder.decodeConditions(Uint8Array.from(Buffer.from(chunk.hex, 'hex')), map.functions.chunks.length, { mapId: map.id, chunkId: chunk.id });
      const visit = (items) => { for (const node of items) {
        if (node.kind === 'cond' && node.code === 1) census.bgm_sites.push({ mapId: map.id, chunkId: chunk.id, offset: node.offset, operands: [...node.operands] });
        if (node.kind === 'branch') for (const branch of node.branches) visit(branch);
      } };
      visit(nodes);
    }
  }
  const bgmMaps = new Set(census.bgm_sites.map((site) => site.mapId));
  census.maps_without_bgm_condition = maps.filter((map) => !bgmMaps.has(map.id)).map((map) => map.id);
  census.entry_bgm_sites = census.bgm_sites.filter((site) => site.chunkId === 0).length;
  census.non_entry_bgm_sites = census.bgm_sites.length - census.entry_bgm_sites;
  const after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = JSON.stringify(toolBefore) === JSON.stringify(toolFiles.map((file) => sha(readFileSync(file))));
  const certified = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged);
  return {
    schema_version: 1, audit_kind: 'rop1-audio-native-derived-host-seams', pack: 1,
    status: !certified ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_audio_parity: 'NOT_PROVEN', source_before: before, source_after: after,
    native_binary: NATIVE_PATH, native_sha256: native.sha256,
    tool_sha256: Object.fromEntries(toolFiles.map((file, index) => [file, toolBefore[index]])), tools_unchanged: toolsUnchanged,
    extracted_host_sha256: host.hashes, extracted_host_lf_sha256: host.hashes_lf,
    oracle_kind: 'Main-reviewed ARM control flow and GOT/data; not native CPU execution',
    duration_ms: Math.round(performance.now() - started),
    cases: checks.reduce((sum, row) => sum + row.cases, 0), mismatches: checks.reduce((sum, row) => sum + row.mismatches, 0), checks, census,
    not_checked: [
      'Audible playback, audio decoding, waveform, volume, autoplay policy, device/browser execution',
      'Full original-APK CPU execution, exact frame/timing correspondence and full options-menu input routing',
      'Playable routes, asynchronous/delayed entry conditions, minigame/title/terminal owners and SFX',
      'IDs outside 0..8, enabled flags other than 0/1, and unrelated timer/display/gesture I/O',
      'Synthetic selection cases are not 423 completed game routes; corpus census alone proves no reachability',
      `Mid-room condition exposure is NOT_PROVEN; corpus has ${census.entry_bgm_sites} entry and ${census.non_entry_bgm_sites} non-entry BGM sites`,
    ],
  };
}

async function main() {
  let root = process.cwd(), output;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-audio-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++];
    if (option === '--root') root = resolve(args[i]);
    else output = resolve(args[i]);
  }
  const report = await runFastAudit(root);
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json);
  process.exitCode = report.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 2; });
}
