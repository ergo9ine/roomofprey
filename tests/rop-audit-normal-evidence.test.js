// Synthetic saved bytes only: no VM, app, native CPU, Canvas or browser run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { verifyNormalRouteEvidence } from '../tools/rop-audit/rop1-normal-evidence.mjs';
import { createEvidenceBudget, digest, verifySavedPictures } from '../tools/rop-audit/rop1-parity-evidence.mjs';
import { NORMAL_APP_OBSERVER, NORMAL_PACK_OBSERVER, NORMAL_PACK_CLOSURE_USE, clockSites,
  extractNormalPackSourceClosure, isNormalPackSourcePath, normalSourceRelative } from '../tools/rop-audit/rop1-normal-realm.mjs';
import { extractNormalAppClosure, freeNames, NORMAL_APP_ROOTS } from '../tools/rop-audit/rop1-normal-app-closure.mjs';
import { deriveNormalNativeSymbols } from '../tools/rop-audit/rop1-normal-elf-metadata.mjs';

const START = 100000, STEP = 55, RETURN = 0x200ff000;
const BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize', 'loadCommon', 'LoadFrame_loadtitleBack', 'TitleFrame_Initialize', 'TitleFrame_SetElementFunc'];
const OWNERS = { title: ['MainFrame_Null', 'TitleFrame_Render', 'TitleFrame_KeyPressed'], main: ['MainFrame_Null', 'MenuFrame_Render', 'MenuFrame_KeyPressed'],
  new: ['MainFrame_Null', 'NewGame_Render', 'NewGame_KeyPressed'], confirm: ['MainFrame_Null', 'NewGameSub_Render', 'NewGameSub_KeyPressed'],
  load: ['LoadFrame_Process', 'LoadFrame_Render', 'MainFrame_NullKey'], event: ['MainFrame_Null', 'EventMgr_Render', 'EventMgr_KeyPressed'], room: ['GameFrame_Process', 'GameFrame_Render', 'GameFrame_KeyPressed'] };
const READS = { _bInGame: 1, _curMapNum: 1, _mapToLoad: 1, _loadWhat: 4, _loadStep: 4, mainFrame: 4, _imgNoteTitle: 8, _bSkipEvent: 1,
  _curScrToken: 12, _queue: 16, _iSubSel: 1, _iMaxSel: 1, _isFileExist: 1, nBASE_Process: 4, nBASE_Render: 4, nBASE_KeyPressed: 4 };
const BANKS = { _switchChar: 7, _switchKeyword: 21, _switchQuest: 14, _switchEvent: 27, _switchMap: 60, _switchUnder: 3, _switchNPC: 143,
  _switchEnd: 3, _useData: 3, _bag: 15, _cntClear: 1, _idxEdgeMap: 4 };
// Pinned guest bytes are permitted read-only metadata input, never executed.
const guestPath = resolve(dirname(fileURLToPath(import.meta.url)), '../.analysis/rop4/native/libroomofprey1.arm32');
const guestBytes = readFileSync(guestPath), guestMetadata = deriveNormalNativeSymbols(guestBytes);
function recipe() { return { version: 1, profile: 'fresh-start-first-stable-room', bootstrap: BOOT, clock_start_ms: START, step_ms: STEP, max_ticks: 2550,
  max_title_ticks: 20, max_owner_wait_ticks: 12, max_opening_ticks: 2500, max_dialogue_confirms: 350, confirm_every_ticks: 4, max_wall_seconds: 120,
  host_call_limit: 10000000, heap_limit_bytes: 0xc000000, wall_budget_scope: 'runner admission/native initialization/normal drive; afterproof is separately bounded metadata',
  max_captures: 8192, max_reads: 200000, max_events: 40000, max_uncompressed_frame_bytes: 1536 * 1024 * 1024, max_output_bytes: 256 * 1024 * 1024,
  call_limits: { count: 0, timeout_ms: 30000 }, keys: { title: 53, main: 53, new: 53, confirm: 53 }, opening_maps: [105, 106, 0], stable_room_map: 0,
  storage: 'new-empty-in-memory-MX-adapter', ad_adapter: { symbol: '_ZN14AndroidService17startFullScreenAdEv', result_signed: -1, callback: 'none' },
  owner_vectors: OWNERS, capture_stages: ['before-key', 'pressed', 'process', 'render', 'released'],
  direct_gameplay_calls: ['MainFrame_Process', 'MainFrame_Render', 'MainFrame_KeyPressed', 'MainFrame_KeyReleased'], game_state_writes: false, checkpoint_restore: false,
  automatic_retry: false, first_room_paint: 'actual GameFrame_Render under returned MainFrame_Render, stable before and after' }; }
const clone = value => structuredClone(value);
const publicHtml = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../public/index.html'), 'utf8');
const CLEANUP = ['retain-realm-ledger', ...Array.from({ length: 4 }, (_, i) => 'restore-forwarding-' + i),
  'unmount-title', 'unmount-secondary', 'clear-raf', 'close-realm', 'restore-raster-environment'];
// Synthetic construction events, never a migration/repair of saved audit
// bytes. Each fixture explicitly declares request, completion and capture.
function constructRenderTimeline(events) {
  for (const [order, [kind, value]] of events.entries()) {
    assert.ok(['request', 'complete', 'capture'].includes(kind));
    value[{ request: 'requested_order', complete: 'completed_order', capture: 'observation_order' }[kind]] = order;
  }
}
function constructFinalRoomTimeline(web) {
  assert.equal(web.receipts.length, 1);
  constructRenderTimeline([...web.rows.slice(0, -2).map(row => ['capture', row]),
    ['request', web.receipts[0]], ['complete', web.receipts[0]], ...web.rows.slice(-2).map(row => ['capture', row])]);
}
function crc(bytes) { let c = 0xffffffff; for (const byte of bytes) { c ^= byte; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
function pngBytes(rgba) { const chunk = (name, data) => { const type = Buffer.from(name), out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length); type.copy(out, 4); data.copy(out, 8); out.writeUInt32BE(crc(Buffer.concat([type, data])), 8 + data.length); return out; };
  const header = Buffer.alloc(13); header.writeUInt32BE(240); header.writeUInt32BE(400, 4); header[8] = 8; header[9] = 6;
  const raw = Buffer.alloc(400 * 961); for (let y = 0; y < 400; y++) rgba.copy(raw, y * 961 + 1, y * 960, (y + 1) * 960);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function fixture(t, modularPack = false) {
  const directory = mkdtempSync(resolve(tmpdir(), 'rop-normal-saved-test-')); t.after(() => { assert.ok(directory.startsWith(resolve(tmpdir(), 'rop-normal-saved-test-'))); rmSync(directory, { recursive: true, force: true }); });
  const root = resolve(directory, 'project'), inventory = [], addPin = (path, bytes, sha256 = digest('synthetic-original')) => { const p = { path, bytes, sha256 }; inventory.push(p); return p; };
  const source = { fingerprint: digest('fp'), version: 1, pack: 1, head: 'a'.repeat(40), tracked_diff_sha256: digest('tracked'), untracked_sha256: digest('untracked'),
    untracked_files: [], ignored_inputs_sha256: digest('ignored'), ignored_input_files: 0 };
  const runtimePath = resolve(root, 'runtime/native.py'), runtimeHash = digest('native-runtime'); addPin(runtimePath, 17, runtimeHash);
  const runtime = { python: 'synthetic-python', unicorn: '2.1.4', pyelftools: '0.33', files: { [runtimePath]: runtimeHash } };
  const archive = addPin(resolve(root, 'roomofprey1_64bit_v6.apk'), 128, 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a');
  const driver = addPin(resolve(root, 'tools/rop-audit/rop1_normal_start_cpu.py'), 99, digest('driver'));
  const original = { apk_sha256: archive.sha256, guest_sha256: 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930',
    vfs_sha256: '5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b' };
  const raw = Buffer.alloc(192000), rawHash = digest(raw), compressed = deflateSync(raw).toString('base64');
  const native = { kind: 'original-arm-normal-start-first-stable-room', schema: 'rop1-native-normal-start-v1', status: 'NATIVE_NORMAL_START_OBSERVED', error: null,
    recipe: recipe(), source_before: source, source_after: source, source_sealed: true, runtime_before: runtime, runtime_after: runtime, runtime_unchanged: true,
    original, original_archive_before: archive, original_archive_after: archive, original_unchanged: true, driver_sha256: driver.sha256,
    automatic_retry: false, game_state_supplied: false, initial_call_count: 0, physical_android_pixel_parity: 'NOT_PROVEN', full_rop1_parity: 'NOT_PROVEN',
    execution_wall_ms: 12, elapsed_wall_ms: 15, calls: [], commands: [], observations: [], frames: [], reads: [], events: [], clock_receipts: [], inputs: [], paint_receipts: [] };
  const helper = addPin(resolve(root, 'tools/rop-audit/rop1_process_timer.py'), 99, digest('synthetic-helper-source'));
  const system = resolve(directory, 'Windows/System32'), dll = { path: resolve(system, 'winmm.dll'), bytes: 4096, sha256: digest('synthetic-system-dll') };
  // This is a synthetic serialized receipt fixture, never actual OS execution.
  native.host_timing = { schema: 'rop1-process-local-timer-v1', policy: { name: 'windows-process-local-1ms', period_ms: 1,
    minimum_windows_build: 19041, persistent_configuration: false }, synthetic: false, injected_factory: false, helper,
    status: 'CLOSED', windows: { platform: 'win32', major: 10, minor: 0, build: 26200, platform_id: 2 }, loaded_dll: dll.path,
    system_directory: system, dll_before: dll, dll_after: clone(dll), api_receipts: ['timeBeginPeriod', 'timeEndPeriod'].map((name, index) =>
      ({ index, name, period_ms: 1, returncode: 0, returned: true, error: null })), closed: true, errors: [], body_error: null };
  let tick = 0, clock = START, phase = 'bootstrap';
  const state = { owners: OWNERS.title, map: 0, map_to_load: -1, load_what: 6, load_step: 0, main_frame: 8, bInGame: 0, note_title: [1, 111], skip: 0,
    token: [0, 0, 0], queue: [0, 0xffffffff, 0, 0], main_selection: 0, new_selection: 0, confirm_selection: 0, confirm_max: 1, checkpoint_exists: 0 };
  const data = () => ({ _bInGame: [state.bInGame], _curMapNum: [state.map], _mapToLoad: [state.map_to_load & 255], _loadWhat: [state.load_what],
    _loadStep: [state.load_step], mainFrame: [state.main_frame], _imgNoteTitle: state.note_title, _bSkipEvent: [state.skip], _curScrToken: state.token,
    _queue: state.queue, _iSubSel: [state.confirm_selection], _iMaxSel: [state.confirm_max], _isFileExist: [state.checkpoint_exists],
    nBASE_Process: [guestMetadata.functions[state.owners[0]].address], nBASE_Render: [guestMetadata.functions[state.owners[1]].address], nBASE_KeyPressed: [guestMetadata.functions[state.owners[2]].address] });
  const read = (symbol, size, values, offset = 0) => { const bytes = Buffer.alloc(size); if (size === 1) bytes[0] = values[0]; else values.forEach((v, i) => bytes.writeUInt32LE(v, i * 4));
    native.reads.push({ symbol, size, offset, hex: bytes.toString('hex'), call_index: native.calls.length - 1, frame: tick, phase, clock_ms: clock }); };
  const stateRead = () => { const d = data(); for (const [symbol, size] of Object.entries(READS)) read(symbol, size, d[symbol]); read('_mainMenu', 1, [state.main_selection], 3); read('_subMenu', 1, [state.new_selection], 3); };
  const event = (kind, fields = {}) => { const d = data(); for (const symbol of ['_bInGame', '_loadWhat', '_mapToLoad', '_imgNoteTitle']) read(symbol, READS[symbol], d[symbol]);
    const row = { index: native.events.length, kind, frame: tick, phase, clock_ms: clock, call_index: native.calls.length - 1, top_call: native.calls.at(-1).name,
      bInGame: state.bInGame, load_what: state.load_what, map_to_load: state.map_to_load, note_title: clone(state.note_title),
      pc: guestMetadata.functions[kind]?.code_offset ?? 0, return_to: guestMetadata.functions[native.calls.at(-1).name].code_offset + 4, args: Array(8).fill(0), ...fields };
    native.events.push(row); return row; };
  const call = (name, args = [], inside = () => {}) => { native.commands.push({ call: name, args }); native.calls.push({ name, args, at_ms: clock, instruction_limit: 0, timeout_ms: 30000,
    elapsed_ms: 0, pc: RETURN, lr: 123, args_at_return: [0, 0, 0, 0], stack_tail: Array(16).fill(0) }); inside(); native.observations.push({ call: name, r0: 0 }); };
  const capture = label => { const index = native.commands.length; native.commands.push({ frame: label }); native.observations.push({ frame: label, width: 240, height: 400, format: 'RGB565LE', sha256: rawHash, deflate_base64: compressed });
    stateRead(); const row = { index: native.frames.length, label, frame: tick, phase, clock_ms: clock, command_index: index, observation_index: index, call_count: native.calls.length, sha256: rawHash, state: clone(state) };
    native.frames.push(row); return row; };
  const pulse = (label, key, process = () => {}, paint = () => {}) => { if (key) { const before = capture(label + '-before-key'); native.inputs.push({ index: native.inputs.length, label, key: 53, frame: tick, clock_ms: clock, before_frame_index: before.index }); call('MainFrame_KeyPressed', [53]); capture(label + '-pressed'); }
    const index = native.commands.length; native.commands.push({ clock_ms: clock + STEP }); clock += STEP; native.observations.push({ clock_ms: clock });
    native.clock_receipts.push({ frame: tick, command_index: index, before_ms: clock - STEP, after_ms: clock, delta_ms: STEP });
    call('MainFrame_Process', [], process); capture(label + '-process'); const renderIndex = native.calls.length; call('MainFrame_Render', [], paint); const row = capture(label + '-render');
    if (key) { call('MainFrame_KeyReleased', [53]); capture(label + '-released'); native.inputs.at(-1).released_call_index = native.calls.length - 1; } tick++; return { row, renderIndex }; };
  BOOT.forEach(name => call(name)); phase = 'title'; capture('title-initial');
  pulse('title-gate-0', false, () => state.main_frame++); pulse('title-gate-1', false, () => state.main_frame++);
  pulse('title-accept', true, () => { state.owners = OWNERS.main; }); phase = 'main';
  pulse('main-game-start', true, () => { state.owners = OWNERS.new; }); phase = 'new';
  pulse('newgame-fresh', true, () => { state.owners = OWNERS.confirm; }); phase = 'confirm';
  pulse('fresh-yes', true, () => {
    event('loader6-before-finalize', { pc: 0x4d790 }); event('MenuFrame_Finalize', { return_to: 0x4d794 });
    state.bInGame = 1; state.note_title[1] = 0; event('loader6-after-finalize', { pc: 0x4d794 });
    const resource = event('MI_LoadImageAll', { name: 'p/RMNT', destination: '_imgNoteTitle' }); state.note_title[1] = 222;
    event('loader6-after-resource-reload', { pc: 0x4d798 }); for (const map of [105, 106, 0]) event('onMsgLoadMap', { args: [map, ...Array(7).fill(0)] });
    event('platform-ad-unavailable', { result_signed: -1, callback: 'none' }); state.owners = OWNERS.room;
    native.entry_guard = { status: 'ENTRY_PRECONDITION_OBSERVED', loader_call_index: native.calls.length - 1, resource_event_index: resource.index, note_title: clone(state.note_title) };
  }); phase = 'opening'; stateRead(); const before = clone(state); call('getCameraState'); phase = 'first-room-stable';
  const last = pulse('first-room-stable', false, () => {}, () => { const e = event('GameFrame_Render'); stateRead(); native.paint_receipts.push({ index: 0, event_index: e.index, call_index: e.call_index,
    frame: tick, clock_ms: clock, entry_pc: e.pc, return_to: e.return_to, owner_at_entry: OWNERS.room, parent_call_returned: true, parent_return_pc: RETURN }); });
  stateRead(); const banks = {}; for (const [symbol, size] of Object.entries(BANKS)) { const bytes = Buffer.alloc(size, symbol === '_bag' ? 255 : 0); native.reads.push({ symbol, size, offset: 0,
    hex: bytes.toString('hex'), call_index: native.calls.length - 1, frame: tick, phase, clock_ms: clock }); banks[symbol] = bytes.toString('hex'); }
  native.final = { before, after: clone(state), frame_index: last.row.index, paint_receipt_index: 0, call_index: last.renderIndex, frame: tick, clock_ms: clock, banks };
  native.completed_ticks = tick; native.capture_coverage = { framebuffers: native.frames.length, uncompressed_bytes: native.frames.length * 192000, all_command_frames_retained: true };
  const rgba = Buffer.alloc(384000); for (let p = 3; p < rgba.length; p += 4) rgba[p] = 255;
  const save = (name, bytes) => { const path = resolve(directory, name); writeFileSync(path, bytes); return { path, bytes: bytes.length, sha256: digest(bytes) }; };
  const image = save('web.png', pngBytes(rgba)), originalPng = save('native.png', pngBytes(rgba));
  const sourceRoot = resolve(root, 'src');
  const moduleRecord = (path, text, observerSuffix = null) => ({ path, identifier: pathToFileURL(path).href,
    bytes: Buffer.byteLength(text), sha256: digest(text), compiled_sha256: digest(text + (observerSuffix ?? '')),
    observer_appended: observerSuffix !== null, source: text, sites: clockSites(text) });
  let m, modules, appClosure, appClosureUse;
  if (modularPack) {
    const entrySource = 'import { isRoomIdle } from "./core/player-actions.js";\n'
      + 'import { hostLabel } from "./host/state.js";\n'
      + 'export function bootPack1() { return Date.now() + (isRoomIdle() ? hostLabel : 0); }\n';
    m = moduleRecord(resolve(sourceRoot, 'packs/rop1/index.js'), entrySource, NORMAL_PACK_OBSERVER);
    modules = [m, moduleRecord(resolve(sourceRoot, 'packs/rop1/host/state.js'), 'export const hostLabel = 1;\n'),
      moduleRecord(resolve(sourceRoot, 'packs/rop1/core/player-actions.js'), 'export function isRoomIdle() { return true; }\n')];
    for (const row of modules) addPin(row.path, row.bytes, row.sha256);
    const packRows = modules.map(row => ({ path: normalSourceRelative(row.path, sourceRoot), bytes: row.bytes, sha256: row.sha256 }))
      .filter(row => isNormalPackSourcePath(row.path));
    appClosure = extractNormalPackSourceClosure(packRows);
    appClosureUse = NORMAL_PACK_CLOSURE_USE;
  } else {
    const moduleSource = 'import { dependency } from "./dep.js";\nexport function tick() { return Date.now() + dependency; }\n'
      + NORMAL_APP_ROOTS.map(name => `function ${name}() {}`).join('\n')
      + '\nconst canvas = document.getElementById("game"); const renderer = {}; const GAME_SELECTION = {selector:false};\n'
      + 'let ' + freeNames(NORMAL_APP_OBSERVER).filter(name => !new Set([...NORMAL_APP_ROOTS, 'canvas', 'renderer']).has(name)).join(',') + ';\n'
      + 'function installBackGestureClr() {} function installMarginTouchClamp() {} function installGhostClickFilter() {} function installFocusModality() {}\n'
      + 'document.addEventListener("keydown", function key(){}); document.addEventListener("keyup", function release(){}); canvas.addEventListener("pointerdown", function pointer(){});\n'
      + 'installBackGestureClr(); installMarginTouchClamp(); installGhostClickFilter(); try { installFocusModality(); } catch(error) {}\n'
      + 'renderer.setEffectsHost({}); if (GAME_SELECTION.selector) { boot(); } else { startRoP2(); }\n';
    m = moduleRecord(resolve(sourceRoot, 'app.js'), moduleSource, NORMAL_APP_OBSERVER);
    const dep = moduleRecord(resolve(sourceRoot, 'dep.js'), 'export const dependency = 0;\n');
    for (const row of [m, dep]) addPin(row.path, row.bytes, row.sha256);
    modules = [m, dep];
    appClosure = extractNormalAppClosure(moduleSource);
    appClosureUse = 'SOURCE_METADATA_ONLY_FULL_ORIGINAL_APP_MODULE_EXECUTED_WITH_READ_ONLY_OBSERVER_SUFFIX';
  }
  const html = addPin(resolve(root, 'public/index.html'), Buffer.byteLength(publicHtml), digest(publicHtml));
  const imageSource = addPin(resolve(root, 'public/assets/images/synthetic.png'), 15, digest('synthetic image'));
  const assetJsonSources = ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text'].map(name => {
    const source = name === 'manifest' ? JSON.stringify({ images: [{ src: '/assets/images/synthetic.png', id: imageSource.sha256 }] }) : '{}';
    return { ...addPin(resolve(root, 'public/assets', name + '.json'), Buffer.byteLength(source), digest(source)), source };
  });
  const canvasBase = resolve(root, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs'), canvasFiles = {};
  for (const name of ['canvas/package.json', 'canvas/index.js', 'canvas-win32-x64-msvc/canvas.node']) {
    canvasFiles[name] = addPin(resolve(canvasBase, name), name.length, digest(name)).sha256;
  }
  const canvasRuntime = { node: 'v24.13.0', version: '1.0.9', files: canvasFiles };
  const web = { audit_kind: 'actual-product-module-normal-start-web', status: 'WEB_NORMAL_START_OBSERVED', full_pack_parity: 'NOT_PROVEN',
    limits: { start_ms: START, pulse_ms: STEP, max_pulses: 2550, max_inputs: 256, max_rows: 4096, title_budget: 96, opening_budget: 1800, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 180000 },
    errors: [], modules, app_closure: appClosure, app_closure_use: appClosureUse,
    assets: [...assetJsonSources.map((row, i) => ({ path: row.path, bytes: row.bytes, sha256: row.sha256, url: 'assets/' + ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text'][i] + '.json' })), { ...imageSource, url: '/assets/images/synthetic.png' }], asset_json_sources: assetJsonSources,
    dom: { ids: [...publicHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]).sort(), html_sha256: html.sha256, html_source: publicHtml, limits: ['Static CPU DOM, not browser HTML/CSS/GPU/OS proof'] },
    cleanup: { error: null, errors: [], pending_raf: 0, pending_paint: 0, pending_decode: 0, wall_timers: 0, realm_closed: true, restored_forwarding_observers: 4,
      steps: CLEANUP.map(phase => ({ phase, ok: true, clock_ms: START + STEP * 6 })) }, rows: [], inputs: [], receipts: [],
    instructions: [{ index: 0, stage: 'opening', clock_ms: START + STEP * 5, map: 105, chunk: 0, offset: 0, opcode: 0, operands: [] }], lifecycle: [], clock_ledger: [], png_files: [image] };
  const pulseStage = ms => ['actual-module-boot', 'actual-module-boot', 'title-accept', 'main-start', 'new-fresh', 'fresh-yes', 'first-stable-room'][(ms - START) / STEP];
  const clockRow = (kind, clock_ms, fields) => { const row = { index: web.clock_ledger.length, kind, clock_ms, ...fields }; web.clock_ledger.push(row); web.lifecycle.push({ ...clone(row), stage: pulseStage(clock_ms) }); };
  for (const moduleRecord of modules) clockRow('module-compiled', START, { ...moduleRecord, source: undefined, original_prefix_exact: true });
  const clockRead = ms => clockRow('clock-read', ms, { clock_kind: 'Date', value: ms, identifier: m.identifier, source_sha256: m.sha256, compiled_sha256: m.compiled_sha256,
    execution_context_id: 7, script_id: '21', site: m.sites[0] }); clockRead(START);
  const life = (kind, ms, fields = {}) => web.lifecycle.push({ index: web.lifecycle.length, kind, stage: pulseStage(ms), clock_ms: ms, ...fields });
  life('raf-request', START, { id: 1, role: 'app' });
  for (let pulse = 1; pulse <= 6; pulse++) { const ms = START + pulse * STEP; clockRow('clock-advance', ms, { previous: ms - STEP, value: ms }); clockRead(ms);
    life('raf-callback', ms, { id: pulse, role: 'app' });
    if (pulse === 5) { life('live-session-published', ms, { session_id: 1 }); for (const map of [105, 106, 0]) life('actual-map-entered', ms, { map, session_id: 1 }); }
    if (pulse === 6) life('actual-core-didRender', ms, { map: 0, session_id: 1, args: [] });
    life('raf-request', ms, { id: pulse + 1, role: 'app' }); life('scheduled-product-raf', ms, { executed: { clock_ms: ms, started: [pulse], ran: [{ id: pulse, role: 'app' }], cancelled: [], pending: [{ id: pulse + 1, role: 'app' }] } });
  }
  life('realm-closed', START + STEP * 6, { index: web.clock_ledger.length });
  const labels = ['title-accept', 'main-start', 'new-fresh', 'fresh-yes'];
  for (let pair = 1; pair <= 4; pair++) for (const [type, extra] of [['keydown', 0], ['keyup', 1]]) { const node = { node_id: pair, tag: 'BUTTON', id: '', control: null, menu_action: labels[pair - 1], disabled: false, connected: true, active: true };
    web.inputs.push({ index: web.inputs.length, pair, type, label: labels[pair - 1], clock_ms: START + STEP * (pair + extra), key: 'Enter', code: 'Enter', target: node,
      active_after: node, original_target_after: node, defaultPrevented: true, default_activation: { activated: false, reason: type === 'keydown' ? 'prevented' : 'not-enter-keydown', keydown_target: node } }); }
  web.receipts.push({ index: 0, kind: 'renderer-request', screen: 'scene', request: 2, session_id: 1, map_id: 0, clock_ms: START + STEP * 6,
    completed_clock_ms: START + STEP * 6, status: 'painted', causal_current: true, post_session_id: 1, post_map_id: 0, post_request: 2, raw_result: { status: 'painted', geometry: {} } });
  const row = (label, pulse, stage = pulseStage(START + STEP * pulse)) => ({ index: web.rows.length, label, stage, pulse, clock_ms: START + STEP * pulse,
    screen: pulse === 0 ? 'splash' : pulse >= 5 ? 'game' : 'title', request: pulse >= 5 ? 2 : 1, session_id: pulse >= 5 ? 1 : null,
    snapshot: pulse >= 5 ? { mapId: 0, error: null, wait: null, queue: [], cursorCameraTarget: null } : null,
    canvas_hidden: false, menu_open: false, secondary: null, pending_actions: 0, paint_busy: false,
    rgba_sha256: digest(rgba), rgb565_sha256: digest(raw), image, observed_renderer_receipt: pulse === 6 ? 0 : null, latest_renderer_receipt: pulse === 6 ? 0 : null,
    pixel_credit: pulse === 6 ? 'CAUSAL_CURRENT_RENDERER_RECEIPT' : 'SURFACE_OBSERVATION_ONLY' });
  web.rows.push(row('boot-surface', 0), row('startup-title-gate-0', 1));
  for (let pair = 1; pair <= 4; pair++) { const label = labels[pair - 1];
    for (const suffix of ['before', 'pressed', 'async']) web.rows.push(row(label + '-' + suffix, pair, label));
    for (const suffix of ['scheduled', 'released']) web.rows.push(row(label + '-' + suffix, pair + 1, label));
  }
  web.rows.push(row('first-stable-room-scheduled', 6)); web.rows.push(row('first-stable-room', 6)); web.rows.forEach((row, index) => row.index = index);
  web.summary = { pulses: 6, input_pairs: 4, frames: web.rows.length, session_generations: 1, first_stable_room: web.rows.at(-1), source_normalization: 'NONE', boot: 'ACTUAL_MODULE_ENTRY',
    source_body_rewriting: 'NONE_READ_ONLY_OBSERVER_APPENDED', room_paint: 'FRESH_CAUSAL_SAME_OWNER_SESSION_REQUEST', physical_parity: 'NOT_PROVEN' };
  web.clock = { modules: modules.length, reads: 7, timers: 0, denied: 0, clock_ms: START + STEP * 6, logical_ms: STEP * 6, closed: false, security_sandbox: 'NOT_PROVEN_NOT_SECURITY_SANDBOX',
    async_clock_ownership: 'LEXICAL_ASYNC_SITES_DENIED_HELPER_AFTER_AWAIT_NOT_PROVEN', physical_clock_parity: 'NOT_PROVEN' };
  const result = { audit_kind: 'actual-normal-first-room-semantic-boundary', source_before: source, source_after: source, source_sealed: true, status: 'CHECKED_DOMAINS_MATCH', failures: [], full_pack_parity: 'NOT_PROVEN',
    canvas_runtime_before: canvasRuntime, canvas_runtime_after: clone(canvasRuntime), canvas_runtime_unchanged: true,
    screenshots: [{ index: 0, label: 'first-stable-room', original: originalPng.path, web: image.path, original_sha256: originalPng.sha256, web_sha256: image.sha256, original_bytes: originalPng.bytes, web_bytes: image.bytes }] };
  result.original_guest_artifact = save('original-pack1-arm32.elf', guestBytes); result.original_guest_admission_pin = addPin(guestPath, guestBytes.length, digest(guestBytes));
  result.summary = { semantic_pairs: 1, rgb565: { different_pixels: 0, non_opaque_pixels: 0, max_component_delta: 0, bounds: null,
    bands: { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 }, first: [], native_sha256: rawHash, rgba_sha256: digest(rgba) },
    exported_rgba_control: { rgba_different_pixels: 0, rgb565_different_pixels: 0, alpha_different_pixels: 0 },
    native_captures_retained: native.frames.length, web_captures_retained: web.rows.length, web_saved_pngs: 1, native_pulses: tick, web_pulses: 6,
    native_clock_ms: clock, web_clock_ms: START + STEP * 6, native_inputs: 4, web_inputs: 4, clock_lanes: 'DISTINCT_NO_ALIGNMENT_OR_EQUAL_INPUT_CLAIM',
    first_room_paint: 'BOTH_ACTUALLY_RENDERED_AFTER_STABLE_ROOM_ENTRY', exported_rgba_vs_android: 'NOT_PROVEN', full_game_behavior: 'NOT_PROVEN' };
  const repin = () => { result.native_artifact = save('native.json', Buffer.from(JSON.stringify(native))); result.web_artifact = save('web.json', Buffer.from(JSON.stringify(web)));
    result.native_terminal = { exit_code: 0, signal: null, error: null, overflow: false, timeout: false, full_raw: true, raw: {
      stdout: save('native.stdout.bin', Buffer.from(JSON.stringify({ status: native.status, error: native.error, frames: native.frames.length, ticks: native.completed_ticks, output: result.native_artifact.path, sha256: result.native_artifact.sha256 }) + '\n')),
      stderr: save('native.stderr.bin', Buffer.alloc(0)) } }; };
  for (const input of web.inputs) {
    const { index, pair, label, ...delivered } = input;
    const after = { index: web.lifecycle.length, kind: 'actual-focused-key', stage: label, phase: 'keyboard-after', ...clone(delivered) };
    const at = web.lifecycle.findIndex(row => row.clock_ms > input.clock_ms);
    web.lifecycle.splice(at === -1 ? web.lifecycle.length : at, 0, after);
  }
  constructFinalRoomTimeline(web);
  const run = (options = {}) => { repin(); const budget = createEvidenceBudget(), pictures = verifySavedPictures(result, directory, budget);
    return verifyNormalRouteEvidence(result, directory, pictures, options.budget ?? budget, { expectedRuntime: options.runtime ?? runtime, source, manifestPins: inventory }); };
  return { directory, root, native, web, result, source, runtime, inventory, m, run, repin, image, originalPng, rgba, save };
}
function mutateInputAndJournal(fixture, index, mutate) {
  const input = fixture.web.inputs[index]; mutate(input);
  const event = fixture.web.lifecycle.filter(row => row.kind === 'actual-focused-key' && row.phase === 'keyboard-after')[index];
  for (const field of ['type', 'key', 'code', 'target', 'active_after', 'original_target_after', 'defaultPrevented', 'default_activation']) event[field] = clone(input[field]);
}
function replaceAdmittedHtml(fixture, transform) {
  const dom = fixture.web.dom; dom.html_source = transform(dom.html_source); dom.html_sha256 = digest(dom.html_source);
  Object.assign(fixture.inventory.find(pin => pin.path === resolve(fixture.root, 'public/index.html')), { bytes: Buffer.byteLength(dom.html_source), sha256: dom.html_sha256 });
}
function includeSyntheticOpening(f) {
  const w = f.web, end = START + STEP * 8, final = clone(w.rows.at(-1)); w.rows.splice(-2);
  for (const row of w.rows.filter(row => row.pulse === 5)) row.snapshot.wait = 'dialogue';
  const down = { ...clone(w.inputs.at(-2)), index: 8, pair: 5, label: 'opening-confirm-0', clock_ms: START + STEP * 5 };
  const up = { ...clone(w.inputs.at(-1)), index: 9, pair: 5, label: down.label, clock_ms: START + STEP * 6 }; w.inputs.push(down, up);
  const surface = (label, stage, pulse) => { const row = { ...clone(final), index: w.rows.length, label, stage, pulse, clock_ms: START + STEP * pulse };
    if (pulse < 8) { row.snapshot.wait = pulse < 7 ? 'dialogue' : null; row.observed_renderer_receipt = row.latest_renderer_receipt = null; row.pixel_credit = 'SURFACE_OBSERVATION_ONLY'; }
    w.rows.push(row);
  };
  for (const suffix of ['before', 'pressed', 'async']) surface(down.label + '-' + suffix, down.label, 5);
  for (const suffix of ['scheduled', 'released']) surface(down.label + '-' + suffix, down.label, 6);
  surface('opening-1', down.label, 7); surface('first-stable-room-scheduled', 'first-stable-room', 8); surface('first-stable-room', 'first-stable-room', 8);
  w.lifecycle = w.lifecycle.filter(row => !['realm-closed', 'actual-core-didRender'].includes(row.kind));
  for (const row of w.lifecycle.filter(row => row.clock_ms === START + STEP * 6)) row.stage = down.label;
  const life = (kind, pulse, fields = {}) => w.lifecycle.push({ index: w.lifecycle.length, kind, stage: pulse === 8 ? 'first-stable-room' : down.label, clock_ms: START + STEP * pulse, ...fields });
  const clockRow = (kind, pulse, fields) => { const row = { index: w.clock_ledger.length, kind, clock_ms: START + STEP * pulse, ...fields }; w.clock_ledger.push(row); life(kind, pulse, row); };
  for (const pulse of [7, 8]) { const ms = START + STEP * pulse; clockRow('clock-advance', pulse, { previous: ms - STEP, value: ms });
    clockRow('clock-read', pulse, { ...clone(w.clock_ledger.find(row => row.kind === 'clock-read')), index: w.clock_ledger.length, clock_ms: ms, value: ms });
    life('raf-callback', pulse, { id: pulse, role: 'app' }); life('raf-request', pulse, { id: pulse + 1, role: 'app' });
    if (pulse === 8) life('actual-core-didRender', pulse, { map: 0, session_id: 1, args: [] });
    life('scheduled-product-raf', pulse, { executed: { clock_ms: ms, started: [pulse], ran: [{ id: pulse, role: 'app' }], cancelled: [], pending: [{ id: pulse + 1, role: 'app' }] } });
  }
  for (const input of [down, up]) { const { index, pair, label, ...delivered } = input;
    const event = { kind: 'actual-focused-key', stage: label, phase: 'keyboard-after', ...clone(delivered) };
    const at = w.lifecycle.findIndex(row => row.clock_ms > input.clock_ms); w.lifecycle.splice(at, 0, event);
  }
  life('realm-closed', 8, { index: w.clock_ledger.length });
  Object.assign(w.clock, { reads: 9, clock_ms: end, logical_ms: STEP * 8 });
  for (const step of w.cleanup.steps) step.clock_ms = end;
  Object.assign(w.receipts[0], { clock_ms: end, completed_clock_ms: end });
  Object.assign(w.summary, { pulses: 8, input_pairs: 5, frames: w.rows.length, first_stable_room: w.rows.at(-1) });
  Object.assign(f.result.summary, { web_pulses: 8, web_inputs: 5, web_captures_retained: w.rows.length, web_clock_ms: end });
  constructFinalRoomTimeline(w);
}

test('inapplicable result cannot receive normal coverage', () => assert.deepEqual(verifyNormalRouteEvidence({ audit_kind: 'other' }), { applicable: false, all_frames_independently_verified: false }));
test('synthetic complete saved boundary independently reconstructs pixels and explicit limitations', t => {
  const f = fixture(t), v = f.run(); assert.equal(v.status, 'SAVED_NORMAL_BOUNDARY_VERIFIED'); assert.equal(v.rederived_result_status, 'CHECKED_DOMAINS_MATCH');
  assert.equal(v.native_raw_frames_verified, f.native.frames.length); assert.equal(v.web_png_rows_verified, f.web.rows.length); assert.equal(v.recorded_clock_reads_verified, 7); assert.equal(v.canvas_admitted_files_verified, 3);
  assert.equal(v.primary_rgb565.different_pixels, 0); assert.equal(v.exported_rgba_control.rgba_different_pixels, 0);
  assert.equal(v.native_named_state, 'OWNER_SYMBOLS_REDERIVED_FROM_PINNED_ORIGINAL_ELF_AND_CONTIGUOUS_RAW_READS'); assert.equal(v.full_rop1_parity, 'NOT_PROVEN'); assert.equal(v.all_frames_independently_verified, false);
  assert.notEqual(v.native_pulses, v.web_pulses, 'Independent finite lanes must not be falsely time-aligned');
});
test('synthetic modular Pack-1 saved boundary verifies packs/rop1/index.js without legacy app.js', t => {
  const f = fixture(t, true), v = f.run();
  assert.equal(v.status, 'SAVED_NORMAL_BOUNDARY_VERIFIED'); assert.equal(v.source_modules_verified, 3);
  assert.equal(v.primary_rgb565.different_pixels, 0); assert.equal(v.all_frames_independently_verified, false);
  assert.equal(f.web.app_closure_use, NORMAL_PACK_CLOSURE_USE);
  assert.deepEqual(f.web.app_closure.files.map(row => row.path), ['packs/rop1/host/state.js', 'packs/rop1/index.js']);
  assert.equal(f.web.modules.filter(module => module.observer_appended).length, 1);
  assert.equal(f.web.modules.find(module => module.observer_appended).path, resolve(f.root, 'src/packs/rop1/index.js'));
  assert.equal(f.web.modules.some(module => module.path.endsWith('app.js')), false);
});
const mutations = [
  ['missing host timing', f => { delete f.native.host_timing; }, /host timing receipt/],
  ['synthetic host timing', f => { f.native.host_timing.synthetic = true; }, /Synthetic timer/],
  ['injected host timing factory', f => { f.native.host_timing.injected_factory = true; }, /Injected timer factory/],
  ['unclosed host timing', f => { f.native.host_timing.closed = false; }],
  ['old global host timing policy', f => { f.native.host_timing.windows.build = 19040; }, /Bounded integer/],
  ['boolean timing period', f => { f.native.host_timing.policy.period_ms = true; }, /Literal host timing policy/],
  ['timing helper not admitted', f => { f.native.host_timing.helper = { ...f.native.host_timing.helper, sha256: digest('other') }; }, /inventory SHA/],
  ['timing DLL drift', f => { f.native.host_timing.dll_after.sha256 = digest('other'); }, /before\/after/],
  ['relative System32 timing identity', f => { const t = f.native.host_timing; t.loaded_dll = 'System32/winmm.dll'; t.system_directory = 'System32'; t.dll_before.path = t.loaded_dll; t.dll_after.path = t.loaded_dll; }, /Absolute System32/],
  ['timing end missing', f => { f.native.host_timing.api_receipts.pop(); }, /positive matched/],
  ['timing end failed', f => { f.native.host_timing.api_receipts[1].returncode = 1; }, /positive matched/],
  ['timing end boolean', f => { f.native.host_timing.api_receipts[1].returncode = false; }, /positive matched/],
  ['timing period unpaired', f => { f.native.host_timing.api_receipts[1].period_ms = 2; }, /positive matched/],
  ['timing body failed', f => { f.native.host_timing.body_error = 'failed'; }],
  ['native state injection command', f => { f.native.commands[9] = { write: '_bInGame', value: 1 }; }, /state injection|Exact|deep-equal|values/],
  ['native missing observation', f => f.native.observations.pop(), /values|equal/],
  ['native frame SHA corruption', f => { f.native.observations.find(o => o.frame).sha256 = 'a'.repeat(64); }, /raw frame SHA/],
  ['native compressed trailing data even with valid original pixels', f => { const o = f.native.observations.find(o => o.frame); o.deflate_base64 = Buffer.concat([Buffer.from(o.deflate_base64, 'base64'), Buffer.from([0])]).toString('base64'); }, /EOF\/no trailing/],
  ['native returned call PC', f => { f.native.calls[0].pc--; }, /values|equal/],
  ['native returned register does not match observation', f => { f.native.calls[0].args_at_return[0] = 1; }, /r0 register/],
  ['native capture command reference', f => { f.native.frames[0].command_index++; }, /values|equal/],
  ['native clock receipt step corruption', f => { f.native.clock_receipts[0].delta_ms = 54; }, /values|equal/],
  ['native final stable state without raw read proof', f => { f.native.final.after.main_frame++; }, /complete raw named-read/],
  ['native final parent did not return', f => { f.native.paint_receipts[0].parent_call_returned = false; }, /values|equal/],
  ['native final paint event parent changed', f => { f.native.events.at(-1).top_call = 'GameFrame_Render'; }, /values|equal/],
  ['native loader6 resource reload lineage removed', f => { f.native.events.find(e => e.kind === 'MI_LoadImageAll').name = 'other'; }, /values|equal/],
  ['native raw named read changed', f => { f.native.reads.find(r => r.symbol === '_curMapNum').hex = '01'; }, /complete raw named-read/],
  ['native capture coverage count incomplete', f => { f.native.capture_coverage.framebuffers--; }, /values|equal/],
  ['native observed owner labels differ from actual original ELF pointers', f => { const pointer = Buffer.alloc(4); pointer.writeUInt32LE(guestMetadata.functions.GameFrame_Render.address);
    f.native.reads.find(r => r.symbol === 'nBASE_Render').hex = pointer.toString('hex'); }, /Raw native owners|original ELF/],
  ['native painter label and receipt are both forged against code entry', f => { const event = f.native.events.at(-1); event.pc = guestMetadata.functions.TitleFrame_Render.code_offset;
    f.native.paint_receipts[0].entry_pc = event.pc; }, /event PC names original ELF code entry/],
  ['native painter actual caller return points into unrelated title function', f => { const address = guestMetadata.functions.TitleFrame_Render.code_offset + 4;
    f.native.events.at(-1).return_to = address; f.native.paint_receipts[0].return_to = address; }, /return address belongs to MainFrame_Render/],
  ['native paint-entry owner receipt contradicts immediate raw snapshot', f => { f.native.paint_receipts[0].owner_at_entry = OWNERS.event; }, /immediate raw read group/],
  ['original guest admission pin is absent from full original inventory', f => { f.inventory.splice(f.inventory.findIndex(p => p.path === guestPath), 1); }, /absent from original inventory/],
  ['original native driver inventory pin cannot be omitted', f => { f.inventory.splice(f.inventory.findIndex(p => p.path.endsWith('rop1_normal_start_cpu.py')), 1); }, /Original native driver inventory required/],
  ['native source seal drift', f => { f.native.source_after = { ...f.source, fingerprint: digest('different') }; }, /values|equal/],
  ['native runtime inventory subset', f => { f.native.runtime_before = { ...f.runtime, files: {} }; }, /values|equal/],
  ['web compiled source rewriting', f => { f.web.modules[0].compiled_sha256 = digest(f.m.source.replace('Date', 'performance') + NORMAL_APP_OBSERVER); }, /original source prefix/],
  ['web original source body tamper with same inventory pin', f => { f.web.modules[0].source += ' '; f.web.modules[0].bytes++; }, /Original inventory byte count/],
  ['web fake clock AST member location', f => { f.web.modules[0].sites[0].column++; }, /Clock site AST/],
  ['web clock context switches between reads', f => { f.web.clock_ledger.filter(r => r.kind === 'clock-read').at(-1).execution_context_id++; }, /private recorded VM context/],
  ['web clock compiled hash does not identify admitted body', f => { f.web.clock_ledger.find(r => r.kind === 'clock-read').compiled_sha256 = digest('forged'); }, /values|equal/],
  ['web exact Date now site credit removed', f => { f.web.clock_ledger.find(r => r.kind === 'clock-read').site = { ...f.m.sites[0], column: 1 }; }, /admitted synchronous exact AST/],
  ['web independent module prefix source absent from inventory', f => f.inventory.splice(f.inventory.findIndex(p => p.path === f.m.path), 1), /absent from original inventory/],
  ['web resource hash outside original inventory', f => { f.web.assets[0].sha256 = digest('other'); }, /Original inventory SHA/],
  ['web resource path escapes Pack1 media', f => { f.web.assets[0].path = resolve(f.root, 'src/not-pack-media.js'); }, /values|equal/],
  ['web final didRender journal removed', f => { f.web.lifecycle = f.web.lifecycle.filter(e => e.kind !== 'actual-core-didRender'); }, /same-session core didRender/],
  ['web didRender belongs to other session', f => { f.web.lifecycle.find(e => e.kind === 'actual-core-didRender').session_id = 2; }, /same-session core didRender/],
  ['web final renderer request belongs to replaced owner', f => { f.web.receipts[0].post_request++; }, /values|equal/],
  ['web final paint predates last pulse', f => { f.web.receipts[0].clock_ms -= STEP; }, /values|equal|clock/i],
  ['web final surface hash not bound to PNG bytes', f => { f.web.rows.at(-1).rgba_sha256 = digest('forged'); }, /values|equal/],
  ['web RGB565 hash not recomputed from all PNG pixels', f => { f.web.rows[1].rgb565_sha256 = digest('forged'); }, /values|equal/],
  ['web hidden actual canvas', f => { f.web.rows[1].canvas_hidden = true; }, /values|equal/],
  ['weak observed renderer receipt does not belong to current surface owner', f => { f.web.rows[0].observed_renderer_receipt = 0; }, /Exact latest completed weak renderer correlation/],
  ['web pulsed clock has unregistered RAF callback', f => { f.web.lifecycle.find(e => e.kind === 'raf-callback').id = 999; }, /pending pulse snapshot/],
  ['web excludes a saved PNG inventory row', f => { f.web.png_files = []; }, /deduplicated saved PNG/],
  ['scheduled started and ran IDs both forged despite real callback', f => { const e = f.web.lifecycle.find(e => e.kind === 'scheduled-product-raf').executed; e.started = [999]; e.ran = [{ id: 999, role: 'app' }]; }, /actual pending RAF snapshot/],
  ['RAF callback moved to previous valid logical clock grid', f => { f.web.lifecycle.find(e => e.kind === 'raf-callback').clock_ms -= STEP; }, /current monotone logical pulse/],
  ['completed RAF identifier is reused', f => { f.web.lifecycle.filter(e => e.kind === 'raf-request')[1].id = 1; }, /may never be reused/],
  ['realm clock ledger omitted from lifecycle', f => { f.web.lifecycle.splice(f.web.lifecycle.findIndex(e => e.kind === 'clock-read'), 1); }, /mirror complete admitted clock ledger|omitted lifecycle/],
  ['clock-free static dependency omitted while counters and module ledgers are repaired', f => { const removed = f.web.modules.pop(); f.web.clock.modules--;
    f.web.clock_ledger = f.web.clock_ledger.filter(e => e.kind !== 'module-compiled' || e.identifier !== removed.identifier); f.web.clock_ledger.forEach((e, i) => e.index = i);
    f.web.lifecycle = f.web.lifecycle.filter(e => e.kind !== 'module-compiled' || e.identifier !== removed.identifier); }, /complete static import\/re-export module closure/],
  ['focused input target tamper does not match actual keyboard-after', f => { f.web.inputs[0].target.node_id = 999; }, /exactly matches actual keyboard-after/],
  ['focused default activation tamper contradicts adapter reason', f => { f.web.inputs[0].default_activation.activated = true; }, /boolean must match adapter reason/],
  ['input and keyboard-after jointly claim default Enter keyup activation', f => mutateInputAndJournal(f, 1, input => { input.default_activation.activated = true; input.default_activation.reason = 'activate'; }), /keyup cannot perform default activation/],
  ['input and keyboard-after jointly claim Enter keyup keydown reason', f => mutateInputAndJournal(f, 1, input => { input.default_activation.reason = 'prevented'; }), /keyup default reason/],
  ['input and keyboard-after jointly use a disconnected pre-dispatch target', f => mutateInputAndJournal(f, 0, input => { input.target.connected = false; }), /target must already be connected/],
  ['input and keyboard-after jointly use an inactive pre-dispatch target', f => mutateInputAndJournal(f, 0, input => { input.target.active = false; }), /target must be the activeElement/],
  ['input and keyboard-after jointly fake an inactive body fallback', f => mutateInputAndJournal(f, 1, input => { input.target.tag = 'BODY'; input.target.active = false; }), /target must be the activeElement/],
  ['input and keyboard-after jointly replace default activation target', f => mutateInputAndJournal(f, 0, input => { input.default_activation.keydown_target = { ...input.target, node_id: 999 }; }), /original pre-dispatch target/],
  ['input and keyboard-after jointly replace original-target-after identity', f => mutateInputAndJournal(f, 0, input => { input.original_target_after = { ...input.target, node_id: 999 }; }), /immutable node identity/],
  ['input and keyboard-after jointly activate a default-prevented keydown', f => mutateInputAndJournal(f, 0, input => { input.default_activation.activated = true; input.default_activation.reason = 'activate'; }), /prevention must match adapter reason/],
  ['cleanup claims an extra nonexistent forwarding observer', f => { f.web.cleanup.restored_forwarding_observers = 5; }, /Exactly the renderer and three core forwarding observers/],
  ['source closure metadata is forged independently of original full source', f => { f.web.app_closure.units[0].text += ' '; }, /source-extraction manifest differs/],
  ['source metadata is falsely credited as execution host extraction', f => { f.web.app_closure_use = 'EXTRACTED_SOURCE_EXECUTED'; }, /values|equal/],
  ['native execution wall milliseconds coerced from a string', f => { f.native.execution_wall_ms = '12'; }, /assertion failed|expression evaluated|falsy/i],
  ['native elapsed wall precedes execution wall', f => { f.native.elapsed_wall_ms = 1; }, /total elapsed wall time/],
  ['user-visible native capture count is forged', f => { f.result.summary.native_captures_retained++; }, /User-visible summary/],
  ['user-visible primary pixel count is forged', f => { f.result.summary.rgb565.different_pixels++; }, /User-visible summary/],
  ['top source changed after native and web capture', f => { f.result.source_after = { ...f.source, fingerprint: digest('changed') }; }, /values|equal/],
  ['top result worker verifier claim cannot override incomplete native', f => { f.result.direct_verifier = { status: 'PASS' }; f.native.status = 'INCOMPLETE'; }, /values|equal/],
  ['first-room original HTML source missing', f => { delete f.web.dom.html_source; }, /Original inventory byte count|Saved original UTF8 source/],
  ['first-room original HTML source bytes changed', f => { f.web.dom.html_source += ' '; }, /Original inventory byte count/],
  ['first-room static HTML IDs omitted despite valid source', f => { f.web.dom.ids.pop(); }, /values|equal/],
  ['first-room original JSON source missing', f => { f.web.asset_json_sources.pop(); }, /All six original JSON sources/],
  ['first-room JSON source duplicate', f => { f.web.asset_json_sources[1] = clone(f.web.asset_json_sources[0]); }, /Duplicate original JSON source/],
  ['first-room JSON text no longer matches pin', f => { f.web.asset_json_sources[1].source = '{"x":1}'; }, /values|equal/],
  ['first-room actual JSON fetch omitted', f => { f.web.assets.splice(1, 1); }, /All six actual JSON fetches retained/],
  ['first-room stored manifest cannot replace admitted image identity', f => {
    const row = f.web.asset_json_sources[0], value = JSON.parse(row.source); value.images[0].id = digest('different image'); row.source = JSON.stringify(value);
    Object.assign(row, { bytes: Buffer.byteLength(row.source), sha256: digest(row.source) }); Object.assign(f.inventory.find(pin => pin.path === row.path), { bytes: row.bytes, sha256: row.sha256 });
    Object.assign(f.web.assets[0], { bytes: row.bytes, sha256: row.sha256 });
  }, /Manifest image identity/],
  ['first-room Canvas before inventory missing', f => { delete f.result.canvas_runtime_before; }, /Full saved Canvas before\/after inventory/],
  ['first-room Canvas after inventory missing', f => { delete f.result.canvas_runtime_after; }, /Full saved Canvas before\/after inventory/],
  ['first-room Canvas after inventory changed', f => { f.result.canvas_runtime_after.files['canvas/index.js'] = digest('changed'); }, /Canvas runtime changed/],
  ['first-room mutually agreeing Canvas inventories omit original file', f => {
    delete f.result.canvas_runtime_before.files['canvas/index.js']; delete f.result.canvas_runtime_after.files['canvas/index.js'];
  }, /Full original Canvas admission inventory/],
  ['first-room Canvas inventory does not match admitted full pins', f => {
    const at = f.inventory.findIndex(pin => pin.path === resolve(f.root, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs/canvas/index.js'));
    assert.ok(at >= 0, 'Counterexample must remove the intended admitted Canvas pin'); f.inventory.splice(at, 1);
  }, /Full original Canvas admission inventory/],
  ['first-room Canvas runtime version cannot be coerced', f => { f.result.canvas_runtime_before.version = 1.09; f.result.canvas_runtime_after.version = 1.09; }, /values|equal/],
  ['first-room unchanged Canvas boolean cannot substitute for raw inventories', f => { f.result.canvas_runtime_before = null; f.result.canvas_runtime_after = null; }, /Full saved Canvas before\/after inventory/],
  ['first-room positive cleanup steps absent', f => { delete f.web.cleanup.steps; }, /assertion failed|expression evaluated|falsy/i],
  ['first-room cleanup step falsely successful', f => { f.web.cleanup.steps[2].ok = false; }, /Positive cleanup step/],
  ['first-room cleanup step order changed', f => { f.web.cleanup.steps.reverse(); }, /Complete positive normal cleanup phases/],
  ['first-room cleanup step clock predates final picture', f => { f.web.cleanup.steps[0].clock_ms -= STEP; }, /values|equal/],
  ['first-room realm close receipt omitted', f => { f.web.lifecycle = f.web.lifecycle.filter(row => row.kind !== 'realm-closed'); }, /Positive realm close event/],
  ['first-room realm close has wrong retained ledger index', f => { f.web.lifecycle.find(row => row.kind === 'realm-closed').index--; }, /values|equal/],
  ['first-room lifecycle runs after close', f => {
    f.web.lifecycle.push({ kind: 'console-warning', stage: 'first-stable-room', clock_ms: START + STEP * 6, args: [] });
  }, /No lifecycle activity after realm closed/],
  ['first-room lifecycle double close', f => { f.web.lifecycle.push(clone(f.web.lifecycle.at(-1))); }, /No lifecycle activity after realm closed/],
  ['first-room unknown lifecycle kind cannot be ignored', f => {
    const at = f.web.lifecycle.findIndex(row => row.kind === 'raf-request'); f.web.lifecycle.splice(at, 0, { kind: 'fake-core-execute', stage: 'actual-module-boot', clock_ms: START });
  }, /Unregistered normal lifecycle kind/],
  ['first-room unregistered lifecycle stage cannot be ignored', f => { f.web.lifecycle[0].stage = 'supplied-model-room'; }, /Registered normal lifecycle stage/],
  ['first-room queue pending state contradicts positive host clear', f => {
    f.web.lifecycle.splice(-1, 0, { kind: 'raf-cancel', stage: 'first-stable-room', clock_ms: START + STEP * 6, id: 7, role: 'app' });
  }, /One actual app RAF/],
  ['first-room input async surface omitted even after counter repair', f => {
    f.web.rows.splice(f.web.rows.findIndex(row => row.label === 'title-accept-async'), 1); f.web.rows.forEach((row, index) => row.index = index);
    f.web.summary.frames = f.web.rows.length; f.result.summary.web_captures_retained = f.web.rows.length;
  }, /Complete input five-stage and one-per-pulse capture count|dense|order/i],
  ['first-room pulse surface omitted even after counter repair', f => {
    f.web.rows.splice(1, 1); f.web.rows.forEach((row, index) => row.index = index); f.web.summary.frames = f.web.rows.length; f.result.summary.web_captures_retained = f.web.rows.length;
  }, /Complete input five-stage and one-per-pulse capture count|dense|order/i],
  ['first-room equal-count input capture reorder rejected', f => {
    const at = f.web.rows.findIndex(row => row.label === 'title-accept-before'); [f.web.rows[at], f.web.rows[at + 1]] = [f.web.rows[at + 1], f.web.rows[at]];
    f.web.rows.forEach((row, index) => row.index = index);
  }, /Exact normal host capture sequence|order/i],
  ['first-room duplicate input phase cannot fill omitted surface', f => {
    f.web.rows.find(row => row.label === 'main-start-async').label = 'main-start-pressed';
  }, /Exact normal host capture sequence/],
  ['first-room pulse lifecycle has unrelated valid stage', f => { f.web.lifecycle.find(row => row.kind === 'scheduled-product-raf').stage = 'opening'; }, /Every actual scheduled RAF/],
  ['first-room final capture changes state without another input or pulse', f => { f.web.rows.at(-1).unexplained_state = 1; }, /Final capture has no intervening input or RAF/],
  ['render requested order absent', f => { delete f.web.receipts[0].requested_order; }, /order/i],
  ['render completed order absent', f => { delete f.web.receipts[0].completed_order; }, /order/i],
  ['capture observation order absent', f => { delete f.web.rows[0].observation_order; }, /order/i],
  ['legacy actual-shaped raw without any total order cannot be backfilled', f => {
    for (const row of f.web.rows) delete row.observation_order;
    for (const receipt of f.web.receipts) { delete receipt.requested_order; delete receipt.completed_order; }
  }, /order/i],
  ['capture observation order coerced from string', f => { f.web.rows[0].observation_order = '0'; }, /order/i],
  ['capture observation order boolean', f => { f.web.rows[0].observation_order = false; }, /order/i],
];
for (const [name, mutate, reason] of mutations) test('reject ' + name, t => { const f = fixture(t); mutate(f); assert.throws(() => f.run(), reason); });
test('original full runtime is required rather than trusting native before/after self-consistency', t => { const f = fixture(t); assert.throws(() => f.run({ runtime: { ...f.runtime, files: {} } }), /Originally admitted full runtime/); });
test('source inventory runtime hash cannot be silently replaced', t => { const f = fixture(t); const p = f.inventory.find(p => p.path in f.runtime.files); p.sha256 = digest('other'); assert.throws(() => f.run(), /Runtime original full inventory/); });
test('saved evidence cumulative raw cap fails before acceptance', t => { const f = fixture(t), budget = createEvidenceBudget(); budget.limits.raw_bytes = 1; assert.throws(() => f.run({ budget }), /cumulative cap/); });
test('saved evidence elapsed deadline fails before acceptance', t => { const f = fixture(t), budget = createEvidenceBudget(); budget.started -= 60001; assert.throws(() => f.run({ budget }), /time budget/); });
test('pinned artifact byte change is rejected without fresh source probe', t => { const f = fixture(t); f.repin(); writeFileSync(f.result.native_artifact.path, Buffer.from('{}')); const budget = createEvidenceBudget(), pictures = verifySavedPictures(f.result, f.directory, budget);
  assert.throws(() => verifyNormalRouteEvidence(f.result, f.directory, pictures, budget, { expectedRuntime: f.runtime, source: f.source, manifestPins: f.inventory }), /SHA changed/);
});
test('raw stdout announcement must bind the exact native artifact', t => { const f = fixture(t); f.repin(); const receipt = f.result.native_terminal.raw.stdout, value = JSON.parse(readFileSync(receipt.path)); value.sha256 = digest('other');
  const bytes = Buffer.from(JSON.stringify(value)); writeFileSync(receipt.path, bytes); Object.assign(receipt, { bytes: bytes.length, sha256: digest(bytes) });
  const budget = createEvidenceBudget(), pictures = verifySavedPictures(f.result, f.directory, budget); assert.throws(() => verifyNormalRouteEvidence(f.result, f.directory, pictures, budget,
    { expectedRuntime: f.runtime, source: f.source, manifestPins: f.inventory }), /stdout binds complete raw artifact/);
});
test('same primary RGB565 with a one-pixel RGBA delta remains an exported-domain difference', t => { const f = fixture(t); const rgba = Buffer.from(f.rgba); rgba[0] = 1;
  const pin = f.save('web-delta.png', pngBytes(rgba)); f.web.png_files = [pin]; for (const row of f.web.rows) { row.image = pin; row.rgba_sha256 = digest(rgba); }
  Object.assign(f.result.screenshots[0], { web: pin.path, web_sha256: pin.sha256, web_bytes: pin.bytes }); f.result.status = 'DIFFERENCES_FOUND';
  f.result.summary.rgb565.rgba_sha256 = digest(rgba); f.result.summary.exported_rgba_control.rgba_different_pixels = 1;
  const v = f.run(); assert.equal(v.primary_rgb565.different_pixels, 0); assert.equal(v.exported_rgba_control.rgba_different_pixels, 1); assert.equal(v.rederived_result_status, 'DIFFERENCES_FOUND');
});
test('connected active BODY fallback is a legitimate keyup target', t => {
  const f = fixture(t); mutateInputAndJournal(f, 1, input => { input.target.tag = 'BODY'; });
  assert.equal(f.run().status, 'SAVED_NORMAL_BOUNDARY_VERIFIED');
});
test('real handler may detach the original menu button and move focus after a prevented keydown', t => {
  const f = fixture(t); mutateInputAndJournal(f, 0, input => {
    input.original_target_after = { ...input.target, connected: false, active: false };
    input.active_after = { ...input.target, node_id: 999, tag: 'BODY' };
  });
  assert.equal(f.run().status, 'SAVED_NORMAL_BOUNDARY_VERIFIED');
});
for (const [name, transform, reason] of [
  ['duplicate IDs', html => html.replace('id="frame-error"', 'id="game"'), /Duplicate static HTML ID/],
  ['missing canvas', html => html.replace(/<canvas[\s\S]*?<\/canvas>/, ''), /assertion failed|expression evaluated|falsy/i],
  ['wrong tabindex', html => html.replace('tabindex="0"', 'tabindex="-1"'), /values|equal/],
  ['unhidden frame error', html => html.replace('id="frame-error" hidden', 'id="frame-error"'), /assertion failed|expression evaluated|falsy/i],
  ['missing frame error child', html => html.replace(/<p data-frame-error-text><\/p>/, ''), /values|equal/],
  ['broken nesting', html => html.replace('</main>', '</span>'), /Static HTML nesting/],
  ['incomplete entry', html => html.replace('</html>', ''), /Complete actual static HTML entry/],
]) test('first-room independent saved HTML rejects ' + name + ' even when the original pin agrees', t => {
  const f = fixture(t); replaceAdmittedHtml(f, transform); assert.throws(() => f.run(), reason);
});
test('normal saved verifier needs no currently installed product or Canvas files', t => {
  const f = fixture(t); assert.equal(f.run().canvas_admitted_files_verified, 3);
  // The synthetic project paths were never created. All admission comes from
  // stored bytes/pins, not a current probe or reconstruction from this checkout.
  assert.throws(() => readFileSync(resolve(f.root, 'public/index.html')), /ENOENT/);
});
test('normal opening confirmation and subsequent non-key pulse preserve the actual persistent host stage', t => {
  const f = fixture(t); includeSyntheticOpening(f); const v = f.run(); assert.equal(v.web_pulses, 8); assert.equal(v.web_png_rows_verified, 30);
});
test('normal opening pulse omission cannot be repaired by inserting a duplicate valid-clock surface', t => {
  const f = fixture(t); includeSyntheticOpening(f); const row = f.web.rows.find(row => row.label === 'opening-1'); row.label = 'opening-confirm-0-released';
  assert.throws(() => f.run(), /Exact normal host capture sequence/);
});
test('normal opening pulse cannot reset the recorded stage that the actual key helper retains', t => {
  const f = fixture(t); includeSyntheticOpening(f); f.web.rows.find(row => row.label === 'opening-1').stage = 'opening';
  assert.throws(() => f.run(), /Exact normal host capture sequence/);
});
function constructSameClockLaterCompletion(f) {
  includeSyntheticOpening(f); const w = f.web, finalReceipt = w.receipts[0], at = w.rows.findIndex(row => row.label === 'opening-confirm-0-before');
  const earlier = { ...clone(finalReceipt), index: 0, clock_ms: START + STEP * 5, completed_clock_ms: START + STEP * 5 };
  const later = { ...clone(earlier), index: 1 }; finalReceipt.index = 2; w.receipts = [earlier, later, finalReceipt];
  const rows = w.rows; rows[at].observed_renderer_receipt = rows[at + 1].observed_renderer_receipt = 0;
  rows.slice(at + 2, -2).forEach(row => { row.observed_renderer_receipt = 1; });
  rows.slice(-2).forEach(row => { row.observed_renderer_receipt = row.latest_renderer_receipt = 2; });
  constructRenderTimeline([...rows.slice(0, at).map(row => ['capture', row]), ['request', earlier], ['complete', earlier], ['capture', rows[at]], ['request', later],
    ['capture', rows[at + 1]], ['complete', later], ...rows.slice(at + 2, -2).map(row => ['capture', row]),
    ['request', finalReceipt], ['complete', finalReceipt], ...rows.slice(-2).map(row => ['capture', row])]);
  return { earlier, later, before: rows[at], after: rows[at + 2] };
}
test('same-clock later completion is excluded from prior normal captures without dropping exact-latest weak checks', t => {
  const f = fixture(t), evidence = constructSameClockLaterCompletion(f);
  assert.equal(evidence.before.clock_ms, evidence.later.completed_clock_ms);
  assert.ok(evidence.before.observation_order < evidence.later.completed_order && evidence.after.observation_order > evidence.later.completed_order);
  assert.equal(f.run().status, 'SAVED_NORMAL_BOUNDARY_VERIFIED');
});
test('same-clock future completion cannot replace the actually completed normal weak receipt', t => {
  const f = fixture(t), evidence = constructSameClockLaterCompletion(f); evidence.before.observed_renderer_receipt = evidence.later.index;
  assert.throws(() => f.run(), /Exact latest completed weak renderer correlation/);
});
test('a valid old normal weak receipt cannot hide the latest completion before a later capture', t => {
  const f = fixture(t), evidence = constructSameClockLaterCompletion(f); evidence.after.observed_renderer_receipt = evidence.earlier.index;
  assert.throws(() => f.run(), /Exact latest completed weak renderer correlation/);
});
