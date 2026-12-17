// Saved evidence only. No app, native CPU, Canvas, worker or browser execution.
import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { parse } from 'acorn';
import { createEvidenceBudget, containedFile, readEvidence, digest, decodePng, pixelDifference } from './rop1-parity-evidence.mjs';
import { clockSites, NORMAL_APP_OBSERVER, NORMAL_PACK_OBSERVER, NORMAL_PACK_CLOSURE_USE, isNormalObserverEntryPath, isNormalPackSourcePath,
  normalSourceRelative, validateNormalObserver, validateNormalPackSourceClosure } from './rop1-normal-realm.mjs';
import { validateNormalAppClosure } from './rop1-normal-app-closure.mjs';
import { deriveNormalNativeSymbols } from './rop1-normal-elf-metadata.mjs';
import { verifyRenderObservationOrder, completedBeforeObservation } from './rop1-render-observation-order.mjs';
import { NORMAL_SOURCE_MODULE_LIMIT_BYTES } from './rop1-normal-source-limit.mjs';
import { assertNormalHtmlScripts } from './rop1-normal-html-script.mjs';

const START = 100000, STEP = 55, RETURN = 0x200ff000;
const BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize', 'loadCommon',
  'LoadFrame_loadtitleBack', 'TitleFrame_Initialize', 'TitleFrame_SetElementFunc'];
const OWNERS = { title: ['MainFrame_Null', 'TitleFrame_Render', 'TitleFrame_KeyPressed'],
  main: ['MainFrame_Null', 'MenuFrame_Render', 'MenuFrame_KeyPressed'], new: ['MainFrame_Null', 'NewGame_Render', 'NewGame_KeyPressed'],
  confirm: ['MainFrame_Null', 'NewGameSub_Render', 'NewGameSub_KeyPressed'], load: ['LoadFrame_Process', 'LoadFrame_Render', 'MainFrame_NullKey'],
  event: ['MainFrame_Null', 'EventMgr_Render', 'EventMgr_KeyPressed'], room: ['GameFrame_Process', 'GameFrame_Render', 'GameFrame_KeyPressed'] };
const GETTERS = ['EventMgr_isSelectPopup', 'EventMgr_isTalkState', 'EventMgr_isNtPopup', 'getCameraState'];
const AD = '_ZN14AndroidService17startFullScreenAdEv';
const PCS = { 'loader6-before-finalize': 0x4d790, 'loader6-after-finalize': 0x4d794, 'loader6-after-resource-reload': 0x4d798 };
const READS = { _bInGame: 1, _curMapNum: 1, _mapToLoad: 1, _loadWhat: 4, _loadStep: 4, mainFrame: 4,
  _imgNoteTitle: 8, _bSkipEvent: 1, _curScrToken: 12, _queue: 16, _iSubSel: 1, _iMaxSel: 1,
  _isFileExist: 1, nBASE_Process: 4, nBASE_Render: 4, nBASE_KeyPressed: 4 };
const BANKS = { _switchChar: 7, _switchKeyword: 21, _switchQuest: 14, _switchEvent: 27, _switchMap: 60,
  _switchUnder: 3, _switchNPC: 143, _switchEnd: 3, _useData: 3, _bag: 15, _cntClear: 1, _idxEdgeMap: 4 };
const ORIGINAL = { apk_sha256: 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a',
  guest_sha256: 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930',
  vfs_sha256: '5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b' };
const WEB_LIMITS = { start_ms: START, pulse_ms: STEP, max_pulses: 2550, max_inputs: 256, max_rows: 4096,
  title_budget: 96, opening_budget: 1800, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 180000 };
const WEB_CLEANUP = ['retain-realm-ledger', ...Array.from({ length: 4 }, (_, i) => 'restore-forwarding-' + i),
  'unmount-title', 'unmount-secondary', 'clear-raf', 'close-realm', 'restore-raster-environment'];
const JSON_NAMES = ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text'];
const recipe = () => ({ version: 1, profile: 'fresh-start-first-stable-room', bootstrap: BOOT,
  clock_start_ms: START, step_ms: STEP, max_ticks: 2550, max_title_ticks: 20, max_owner_wait_ticks: 12,
  max_opening_ticks: 2500, max_dialogue_confirms: 350, confirm_every_ticks: 4, max_wall_seconds: 120,
  host_call_limit: 10000000, heap_limit_bytes: 0xc000000,
  wall_budget_scope: 'runner admission/native initialization/normal drive; afterproof is separately bounded metadata',
  max_captures: 8192, max_reads: 200000, max_events: 40000, max_uncompressed_frame_bytes: 1536 * 1024 * 1024,
  max_output_bytes: 256 * 1024 * 1024, call_limits: { count: 0, timeout_ms: 30000 }, keys: { title: 53, main: 53, new: 53, confirm: 53 },
  opening_maps: [105, 106, 0], stable_room_map: 0, storage: 'new-empty-in-memory-MX-adapter',
  ad_adapter: { symbol: AD, result_signed: -1, callback: 'none' }, owner_vectors: OWNERS,
  capture_stages: ['before-key', 'pressed', 'process', 'render', 'released'],
  direct_gameplay_calls: ['MainFrame_Process', 'MainFrame_Render', 'MainFrame_KeyPressed', 'MainFrame_KeyReleased'],
  game_state_writes: false, checkpoint_restore: false, automatic_retry: false,
  first_room_paint: 'actual GameFrame_Render under returned MainFrame_Render, stable before and after' });
const hash = value => assert.match(value, /^[0-9a-f]{64}$/);
const uint = value => assert.ok(Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff, 'Unsigned integer receipt');
const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => assert.ok(Number.isSafeInteger(value) && value >= min && value <= max, 'Bounded integer receipt');
const exactKeys = (value, keys) => assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), 'Exact receipt fields');
const vector = (value, size) => { assert.ok(Array.isArray(value)); assert.equal(value.length, size); value.forEach(uint); };
const inside = (base, path) => { const r = relative(base, path); return r && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep); };
function checkpoint(budget) { assert.ok(Date.now() - budget.started <= budget.limits.wall_ms, 'Saved verification time budget'); }
function saved(budget, base, pin, cap) {
  checkpoint(budget); assert.ok(pin && typeof pin.path === 'string'); hash(pin.sha256); integer(pin.bytes, 0, cap);
  const path = containedFile(base, pin.path);
  if (!budget.files.has(path)) { const size = lstatSync(path).size;
    assert.ok(budget.files.size < budget.limits.files && budget.raw_bytes + size <= budget.limits.raw_bytes, 'Saved evidence cumulative cap');
    budget.files.set(path, size); budget.raw_bytes += size;
  }
  const read = readEvidence(base, path, pin.sha256, cap); assert.equal(read.bytes.length, pin.bytes, 'Saved byte count'); checkpoint(budget); return read;
}
function png(budget, bytes) {
  checkpoint(budget); assert.ok(bytes.length >= 24); const key = digest(bytes), cached = budget.decoded.get(key);
  if (cached) { budget.decode_cache_hits++; return cached; }
  const size = bytes.readUInt32BE(16) * bytes.readUInt32BE(20) * 4;
  assert.ok(Number.isSafeInteger(size) && budget.decoded_bytes + size <= budget.limits.decoded_bytes, 'Saved decoded-byte cap');
  const decoded = decodePng(bytes); budget.decoded_bytes += size; budget.decoded.set(key, decoded); checkpoint(budget); return decoded;
}
function words(rgba) { assert.equal(rgba.length, 384000); const out = Buffer.alloc(192000);
  for (let p = 0; p < 96000; p++) out.writeUInt16LE((rgba[p * 4] >> 3) << 11 | (rgba[p * 4 + 1] >> 2) << 5 | rgba[p * 4 + 2] >> 3, p * 2);
  return out;
}
function unpack565(raw) { assert.equal(raw.length, 192000); const out = Buffer.alloc(384000);
  for (let p = 0; p < 96000; p++) { const n = raw.readUInt16LE(p * 2), q = p * 4;
    out[q] = Math.round((n >>> 11) * 255 / 31); out[q + 1] = Math.round(((n >>> 5) & 63) * 255 / 63); out[q + 2] = Math.round((n & 31) * 255 / 31); out[q + 3] = 255;
  } return out;
}
function compareRaw565(native, rgba) {
  const packed = words(rgba); let different = 0, nonOpaque = 0, maxComponentDelta = 0;
  const bounds = [240, 400, -1, -1], first = [], bands = { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 };
  for (let p = 0; p < 96000; p++) { const a = native.readUInt16LE(p * 2), b = packed.readUInt16LE(p * 2), opaque = rgba[p * 4 + 3] === 255;
    if (!opaque) nonOpaque++; if (a === b && opaque) continue;
    different++; const x = p % 240, y = Math.floor(p / 240), delta = Math.max(Math.abs((a >>> 11) - (b >>> 11)), Math.abs(((a >>> 5) & 63) - ((b >>> 5) & 63)), Math.abs((a & 31) - (b & 31)));
    maxComponentDelta = Math.max(maxComponentDelta, delta); bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y); bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
    bands[y < 75 ? 'top' : y < 245 ? 'picture' : y < 285 ? 'version' : y < 330 ? 'prompt' : 'bottom']++; if (first.length < 6) first.push({ x, y, expected565: a, actual565: b, delta });
  }
  return { different_pixels: different, non_opaque_pixels: nonOpaque, max_component_delta: maxComponentDelta, bounds: different ? bounds : null,
    bands, first, native_sha256: digest(native), rgba_sha256: digest(rgba) };
}
function manifestIndex(pins) {
  assert.ok(Array.isArray(pins) && pins.length > 0, 'Original full inventory required'); const out = new Map();
  for (const p of pins) { assert.ok(p && typeof p.path === 'string' && isAbsolute(p.path)); integer(p.bytes, 0); hash(p.sha256);
    const path = resolve(p.path); assert.ok(!out.has(path), 'Duplicate original inventory path'); out.set(path, p);
  } return out;
}
function admitted(pin, inventory) { const p = inventory.get(resolve(pin.path)); assert.ok(p, 'Evidence absent from original inventory');
  assert.equal(pin.bytes, p.bytes, 'Original inventory byte count'); assert.equal(pin.sha256, p.sha256, 'Original inventory SHA'); return p;
}
function sourceBytes(row, inventory, cap) {
  admitted(row, inventory); assert.equal(typeof row.source, 'string', 'Saved original UTF8 source required');
  const bytes = Buffer.from(row.source); assert.ok(bytes.length > 0 && bytes.length <= cap);
  assert.equal(bytes.toString('utf8'), row.source, 'Saved source must roundtrip exact UTF8');
  assert.equal(bytes.length, row.bytes); assert.equal(digest(bytes), row.sha256, 'Saved exact UTF8 source pin'); return bytes;
}
// Same bounded saved-source admission as the boot profile. No current files or
// browser DOM are consulted, and this does not claim CSS/runtime layout parity.
function staticHtml(source) {
  assert.equal((source.match(/<body(?:\s[^>]*)?>/gi) ?? []).length, 1);
  assertNormalHtmlScripts(source);
  const body = /<body(?:\s[^>]*)?>([\s\S]*?)<script\s+type="module"\s+src="src\/(?:app|entry)\.js"><\/script>\s*<\/body>\s*<\/html>\s*$/i.exec(source)?.[1];
  assert.ok(body, 'Complete actual static HTML entry');
  const base = { tag: 'body', attributes: {}, children: [] }, stack = [base], ids = new Map();
  for (const token of body.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []) {
    if (!token.startsWith('<') || token.startsWith('<!--')) continue;
    const close = /^<\/([\w-]+)\s*>$/.exec(token);
    if (close) { assert.ok(stack.length > 1); assert.equal(stack.pop().tag, close[1].toLowerCase(), 'Static HTML nesting'); continue; }
    const opening = /^<([\w-]+)([\s\S]*?)\/?\s*>$/.exec(token); assert.ok(opening);
    const tag = opening[1].toLowerCase(), attributes = {};
    for (const match of opening[2].matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      assert.ok(!Object.hasOwn(attributes, match[1]), 'Duplicate static HTML attribute'); attributes[match[1]] = match[2] ?? match[3] ?? match[4] ?? '';
    }
    const node = { tag, attributes, parent: stack.at(-1), children: [] }; node.parent.children.push(node);
    if (attributes.id) { assert.ok(!ids.has(attributes.id), 'Duplicate static HTML ID'); ids.set(attributes.id, node); }
    if (!['br', 'hr', 'img', 'input', 'meta', 'link', 'source'].includes(tag)) stack.push(node);
  }
  assert.equal(stack.length, 1, 'Unclosed static HTML');
  const canvas = ids.get('game'); assert.ok(canvas); assert.equal(canvas.tag, 'canvas');
  assert.deepEqual([canvas.attributes.width, canvas.attributes.height, canvas.attributes.tabindex], ['240', '400', '0']);
  assert.equal(canvas.parent.attributes.class, 'frame-wrap'); assert.ok(!Object.hasOwn(canvas.attributes, 'hidden'));
  const error = ids.get('frame-error'); assert.ok(error && Object.hasOwn(error.attributes, 'hidden')); assert.equal(error.children.length, 3);
  assert.deepEqual(error.children.map(n => n.tag), ['p', 'button', 'button']);
  for (const [i, attr] of ['data-frame-error-text', 'data-frame-error-retry', 'data-frame-error-continue'].entries()) assert.ok(Object.hasOwn(error.children[i].attributes, attr));
  assert.ok(Object.hasOwn(error.children[2].attributes, 'hidden'));
  assert.equal(ids.get('panel-minigame')?.parent.attributes.id, 'panels'); assert.ok(Object.hasOwn(ids.get('panel-minigame').attributes, 'hidden'));
  return [...ids.keys()].sort();
}
function canvasInventory(before, after, inventory, root) {
  assert.ok(before && after, 'Full saved Canvas before/after inventory required');
  assert.deepEqual(before, after, 'Canvas runtime changed during normal profile'); exactKeys(before, ['node', 'version', 'files']);
  assert.ok(typeof before.node === 'string' && /^v\d+\.\d+\.\d+$/.test(before.node)); assert.equal(before.version, '1.0.9');
  const base = resolve(root, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs'), files = {};
  for (const [path, pin] of inventory) if (inside(base, path) && /\.(js|json|node|dat)$/.test(path)) files[relative(base, path).split(sep).join('/')] = pin.sha256;
  assert.ok(Object.keys(files).length > 0 && Object.keys(files).some(path => path.endsWith('.node')));
  assert.ok(Object.hasOwn(files, 'canvas/package.json'), 'Admitted canvas package metadata required');
  assert.deepEqual(before.files, files, 'Full original Canvas admission inventory, not current installation'); return Object.keys(files).length;
}
function webAssets(w, root, inventory) {
  assert.ok(Array.isArray(w.assets) && w.assets.length >= 6 && w.assets.length <= 8192);
  assert.ok(Array.isArray(w.asset_json_sources) && w.asset_json_sources.length === 6, 'All six original JSON sources required'); const json = new Map();
  for (const row of w.asset_json_sources) { const path = resolve(row.path); assert.ok(!json.has(path), 'Duplicate original JSON source');
    assert.ok(JSON_NAMES.some(name => path === resolve(root, 'public/assets', name + '.json'))); json.set(path, JSON.parse(sourceBytes(row, inventory, 16 * 1024 * 1024)));
  }
  const manifest = json.get(resolve(root, 'public/assets/manifest.json')); assert.ok(Array.isArray(manifest?.images)); const images = new Map();
  for (const image of manifest.images) { assert.ok(typeof image.src === 'string' && !images.has(image.src)); hash(image.id); images.set(image.src, image); }
  const requestedJson = new Set();
  for (const asset of w.assets) { const url = new URL(asset.url, 'http://software.invalid/'); assert.equal(url.origin, 'http://software.invalid'); assert.equal(url.search, ''); assert.equal(url.hash, '');
    const path = resolve(root, 'public', '.' + url.pathname); assert.equal(resolve(asset.path), path); assert.ok(inside(resolve(root, 'public/assets'), path)); admitted(asset, inventory);
    if (images.has(url.pathname)) assert.equal(asset.sha256, images.get(url.pathname).id, 'Manifest image identity');
    else { assert.ok(/^\/assets\/(manifest|sprites|maps|font|catalogs|linked-text)\.json$/.test(url.pathname), 'Unmanifested resource'); assert.ok(json.has(path)); requestedJson.add(path); }
  }
  assert.deepEqual([...requestedJson].sort(), [...json.keys()].sort(), 'All six actual JSON fetches retained');
}
function captureSequence(w, advances, scheduled) {
  assert.equal(w.rows.length, advances + 2 + 4 * (w.inputs.length / 2), 'Complete input five-stage and one-per-pulse capture count');
  let at = 0, pulse = 0, pair = 0, stage = 'actual-module-boot'; const projected = [];
  const take = (label, wantedStage, wantedPulse) => { const row = w.rows[at++]; assert.ok(row, 'Missing declared capture');
    assert.deepEqual([row.label, row.stage, row.pulse], [label, wantedStage, wantedPulse], 'Exact normal host capture sequence'); return row; };
  const pulsed = label => { pulse++; const row = take(label, stage, pulse); projected.push({ stage, clock_ms: row.clock_ms }); return row; };
  take('boot-surface', stage, 0);
  for (let i = 0; w.rows[at]?.label.startsWith('startup-title-gate-'); i++) { assert.ok(i < WEB_LIMITS.title_budget); pulsed('startup-title-gate-' + i); }
  const keyed = label => { const down = w.inputs[pair * 2], up = w.inputs[pair * 2 + 1]; assert.ok(down && up, 'Captured key requires retained input pair');
    assert.equal(down.label, label); assert.equal(down.clock_ms, START + STEP * pulse); assert.equal(up.clock_ms, down.clock_ms + STEP); pair++; stage = label;
    for (const suffix of ['before', 'pressed', 'async']) take(label + '-' + suffix, stage, pulse);
    pulsed(label + '-scheduled'); take(label + '-released', stage, pulse);
  };
  for (const label of ['title-accept', 'main-start', 'new-fresh', 'fresh-yes']) keyed(label);
  stage = 'opening';
  for (let i = 0; w.rows[at]?.label !== 'first-stable-room-scheduled'; i++) {
    assert.ok(i < WEB_LIMITS.opening_budget, 'Opening capture loop budget');
    if (w.rows[at]?.label === 'opening-confirm-' + i + '-before') { assert.equal(i % WEB_LIMITS.opening_confirm_every, 0); keyed('opening-confirm-' + i); }
    else pulsed('opening-' + i);
  }
  stage = 'first-stable-room'; pulsed('first-stable-room-scheduled'); take('first-stable-room', stage, pulse);
  assert.equal(at, w.rows.length, 'No omitted or extra normal captures'); assert.equal(pair * 2, w.inputs.length); assert.equal(pulse, advances);
  assert.deepEqual(projected, scheduled.map(event => ({ stage: event.stage, clock_ms: event.clock_ms })), 'Every actual scheduled RAF has exactly its captured surface');
}
function sourceSeal(source) { exactKeys(source, ['fingerprint', 'version', 'pack', 'head', 'tracked_diff_sha256', 'untracked_sha256', 'untracked_files', 'ignored_inputs_sha256', 'ignored_input_files']);
  assert.equal(source.version, 1); assert.equal(source.pack, 1); assert.match(source.head, /^[0-9a-f]{40}$/);
  for (const name of ['fingerprint', 'tracked_diff_sha256', 'untracked_sha256', 'ignored_inputs_sha256']) hash(source[name]);
  assert.ok(Array.isArray(source.untracked_files) && source.untracked_files.every(v => typeof v === 'string')); integer(source.ignored_input_files);
}
function focusedInputSemantics(input) {
  const nodes = ['target', 'active_after', 'original_target_after'];
  for (const field of nodes) { const node = input[field];
    assert.ok(node && typeof node === 'object', 'Focused node observation required');
    exactKeys(node, ['node_id', 'tag', 'id', 'control', 'menu_action', 'disabled', 'connected', 'active']);
    integer(node.node_id, 1); assert.ok(typeof node.tag === 'string' && /^[A-Z][A-Z0-9-]*$/.test(node.tag), 'Focused element tag');
    for (const name of ['id', 'control', 'menu_action']) assert.ok(node[name] === null || typeof node[name] === 'string', 'Focused element attribute');
    for (const name of ['disabled', 'connected', 'active']) assert.equal(typeof node[name], 'boolean', 'Focused element boolean');
  }
  // enhanceDom's getter is focused ?? doc.body, so its body fallback is also
  // the actual activeElement. dispatchFocusedKey requires a connected target.
  assert.equal(input.target.connected, true, 'Focused key target must already be connected');
  assert.equal(input.target.active, true, 'Focused key target must be the activeElement, including body fallback');
  assert.equal(input.active_after.active, true, 'After focus observation names the actual activeElement');
  assert.equal(input.original_target_after.node_id, input.target.node_id, 'Original key target retains immutable node identity');
  const activation = input.default_activation; exactKeys(activation, ['activated', 'reason', 'keydown_target']);
  assert.equal(typeof activation.activated, 'boolean');
  assert.deepEqual(activation.keydown_target, input.target, 'Default activation retains the original pre-dispatch target');
  if (input.type === 'keyup') {
    assert.equal(activation.activated, false, 'Enter keyup cannot perform default activation');
    assert.equal(activation.reason, 'not-enter-keydown', 'Enter keyup default reason'); return;
  }
  assert.ok(['prevented', 'modified-or-composing', 'repeat', 'not-button', 'original-target-disconnected', 'disabled', 'inert', 'activate'].includes(activation.reason), 'Known Enter keydown default reason');
  assert.equal(activation.activated, activation.reason === 'activate', 'Default activation boolean must match adapter reason');
  assert.equal(input.defaultPrevented, activation.reason === 'prevented', 'Default prevention must match adapter reason');
  if (activation.reason === 'activate') assert.equal(input.target.tag, 'BUTTON', 'Enter default activation belongs to the original button');
  if (activation.reason === 'not-button') assert.notEqual(input.target.tag, 'BUTTON', 'Non-button reason requires a non-button target');
  if (activation.reason === 'original-target-disconnected') assert.equal(input.original_target_after.connected, false, 'Disconnected reason requires a detached original target');
  if (activation.reason === 'disabled') assert.equal(input.original_target_after.disabled, true, 'Disabled reason requires disabled original target');
  // A real key/click handler may remove its old menu button or move focus.
  // Do not require original_target_after.connected/active to remain true.
}
const contextKey = r => JSON.stringify([r.call_index, r.frame, r.phase, r.clock_ms]);
function rawReads(native, metadata) {
  const states = new Map(), events = new Map(), eventOrder = [], banks = {}, r = native.reads;
  assert.ok(Array.isArray(r) && r.length <= 200000 && r.length > 0);
  const statePattern = [...Object.entries(READS).map(([symbol, size]) => [symbol, size, 0]), ['_mainMenu', 1, 3], ['_subMenu', 1, 3]];
  const eventPattern = [['_bInGame', 1, 0], ['_loadWhat', 4, 0], ['_mapToLoad', 1, 0], ['_imgNoteTitle', 8, 0]];
  const pattern = (at, shape) => shape.every(([symbol, size, offset], k) => r[at + k]?.symbol === symbol && r[at + k]?.size === size && r[at + k]?.offset === offset);
  let previous = { call_index: -1, frame: 0, clock_ms: START }, at = 0;
  for (const row of r) { assert.ok(row && typeof row.phase === 'string'); integer(row.call_index, 0, native.calls.length - 1);
    integer(row.frame, 0, native.completed_ticks); integer(row.clock_ms, START, native.final.clock_ms); integer(row.offset, 0, 3); integer(row.size, 1, 143);
    assert.match(row.hex, new RegExp(`^[0-9a-f]{${row.size * 2}}$`));
    assert.ok(row.call_index >= previous.call_index && row.frame >= previous.frame && row.clock_ms >= previous.clock_ms, 'Ordered native read lineage');
    assert.equal(native.calls[row.call_index].at_ms, row.clock_ms, 'Read clock belongs to its actual call'); previous = row;
  }
  const consume = shape => { const rows = r.slice(at, at + shape.length); assert.equal(rows.length, shape.length);
    const key = contextKey(rows[0]); rows.forEach(row => assert.equal(contextKey(row), key, 'Contiguous read context'));
    at += shape.length; return { rows, key, b: Object.fromEntries(rows.map(row => [row.symbol, Buffer.from(row.hex, 'hex')])) };
  };
  while (at < r.length) {
    if (pattern(at, statePattern)) { const start = at, { b, key } = consume(statePattern), list = name => Array.from({ length: b[name].length / 4 }, (_, i) => b[name].readUInt32LE(i * 4));
      const names = [...new Set(Object.values(OWNERS).flat())], owners = ['nBASE_Process', 'nBASE_Render', 'nBASE_KeyPressed'].map(name => {
        const pointer = b[name].readUInt32LE(), found = names.filter(n => metadata.functions[n].address === pointer);
        assert.equal(found.length, 1, 'Exact original ELF symbol maps each raw native owner address'); return found[0]; });
      assert.ok(Object.values(OWNERS).some(v => JSON.stringify(v) === JSON.stringify(owners)), 'Raw native owners form one admitted original vector');
      const state = { owners, map: b._curMapNum[0], map_to_load: b._mapToLoad.readInt8(), load_what: b._loadWhat.readUInt32LE(), load_step: b._loadStep.readUInt32LE(),
        main_frame: b.mainFrame.readUInt32LE(), bInGame: b._bInGame[0], note_title: list('_imgNoteTitle'), skip: b._bSkipEvent[0], token: list('_curScrToken'),
        queue: list('_queue'), main_selection: b._mainMenu[0], new_selection: b._subMenu[0], confirm_selection: b._iSubSel[0], confirm_max: b._iMaxSel[0], checkpoint_exists: b._isFileExist[0] };
      assert.ok([0, 1].includes(state.bInGame) && [0, 1].includes(state.skip));
      if (!states.has(key)) states.set(key, new Set()); states.get(key).add(JSON.stringify(state));
      const previousEvent = eventOrder.at(-1); if (previousEvent?.end === start && previousEvent.key === key) previousEvent.immediate_state = state;
    } else if (pattern(at, eventPattern)) { const { b, key } = consume(eventPattern), value = JSON.stringify({ bInGame: b._bInGame[0], load_what: b._loadWhat.readUInt32LE(),
      map_to_load: b._mapToLoad.readInt8(), note_title: [b._imgNoteTitle.readUInt32LE(), b._imgNoteTitle.readUInt32LE(4)] });
      const k = key + '\0' + value; events.set(k, (events.get(k) ?? 0) + 1);
      eventOrder.push({ key, value, end: at });
    } else if (r[at].symbol === 'mainFrame' && r[at].size === 4 && r[at].offset === 0) at++;
    else { const row = r[at++]; assert.equal(row.size, BANKS[row.symbol], 'Unknown/incomplete native read group'); assert.equal(row.offset, 0);
      assert.equal(row.frame, native.completed_ticks); assert.equal(row.phase, 'first-room-stable'); assert.equal(row.clock_ms, native.final.clock_ms);
      assert.ok(!(row.symbol in banks), 'Duplicate bank read'); banks[row.symbol] = row.hex;
    }
  }
  assert.deepEqual(banks, native.final.banks); assert.deepEqual(Object.keys(banks), Object.keys(BANKS)); assert.equal(banks._bag, 'ff'.repeat(15));
  return { states, events, eventOrder, groups: r.length };
}
function stateProjection(state) { assert.ok(Object.values(OWNERS).some(v => JSON.stringify(v) === JSON.stringify(state.owners)), 'Known observed native owner vector'); return state; }
function stableNative(state) { const q = state.queue; assert.deepEqual(state.owners, OWNERS.room); assert.equal(state.map, 0); assert.equal(state.bInGame, 1);
  assert.deepEqual(state.token, [0, 0, 0]); assert.equal(state.skip, 0); assert.ok(JSON.stringify(q) === JSON.stringify([0, 0xffffffff, 0, 0]) || q[0] !== 0 && q[1] === 0);
}
function verifyHostTiming(t, root, inventory) {
  assert.ok(t && typeof t === 'object', 'Actual process-local host timing receipt required');
  exactKeys(t, ['schema', 'policy', 'synthetic', 'injected_factory', 'helper', 'status', 'windows', 'loaded_dll', 'system_directory',
    'dll_before', 'dll_after', 'api_receipts', 'closed', 'errors', 'body_error']);
  assert.equal(t.schema, 'rop1-process-local-timer-v1');
  assert.deepEqual(t.policy, { name: 'windows-process-local-1ms', period_ms: 1, minimum_windows_build: 19041, persistent_configuration: false }, 'Literal host timing policy');
  assert.equal(t.synthetic, false, 'Synthetic timer cannot certify actual native evidence');
  assert.equal(t.injected_factory, false, 'Injected timer factory cannot certify actual native evidence');
  assert.equal(t.status, 'CLOSED'); assert.equal(t.closed, true); assert.deepEqual(t.errors, []); assert.equal(t.body_error, null);
  exactKeys(t.windows, ['platform', 'major', 'minor', 'build', 'platform_id']);
  assert.equal(t.windows.platform, 'win32'); assert.equal(t.windows.major, 10); assert.equal(t.windows.minor, 0);
  assert.equal(t.windows.platform_id, 2); integer(t.windows.build, 19041, 0x7fffffff);
  exactKeys(t.helper, ['path', 'bytes', 'sha256']); assert.equal(t.helper.path, resolve(root, 'tools/rop-audit/rop1_process_timer.py'));
  integer(t.helper.bytes, 1, 32 * 1024 * 1024); hash(t.helper.sha256); admitted(t.helper, inventory);
  for (const path of [t.loaded_dll, t.system_directory]) {
    assert.ok(typeof path === 'string' && isAbsolute(path), 'Absolute System32 timer identity');
    assert.equal(resolve(path), path, 'Canonical System32 timer identity');
  }
  assert.match(t.system_directory, /(?:^|[\\/])System32$/i); assert.equal(dirname(t.loaded_dll), t.system_directory);
  assert.match(t.loaded_dll, /[\\/]winmm\.dll$/i);
  for (const pin of [t.dll_before, t.dll_after]) { exactKeys(pin, ['path', 'bytes', 'sha256']);
    assert.equal(pin.path, t.loaded_dll); integer(pin.bytes, 1, 32 * 1024 * 1024); hash(pin.sha256); }
  assert.deepEqual(t.dll_after, t.dll_before, 'Observed System32 timer DLL before/after identity');
  assert.deepEqual(t.api_receipts, ['timeBeginPeriod', 'timeEndPeriod'].map((name, index) =>
    ({ index, name, period_ms: 1, returncode: 0, returned: true, error: null })), 'Exact positive matched process timer pair');
  // The helper itself is admitted source. OS module identity is an observed
  // host receipt, not part of the original Unicorn core or OS-wide restoration.
}
function verifyNative(n, source, runtime, inventory, budget, metadata) {
  assert.equal(n.kind, 'original-arm-normal-start-first-stable-room'); assert.equal(n.schema, 'rop1-native-normal-start-v1');
  assert.equal(n.status, 'NATIVE_NORMAL_START_OBSERVED'); assert.equal(n.error, null); assert.deepEqual(n.recipe, recipe());
  assert.deepEqual(n.source_before, source); assert.deepEqual(n.source_after, source); assert.equal(n.source_sealed, true);
  assert.ok(runtime && Object.keys(runtime.files ?? {}).length > 0, 'Originally admitted full runtime required');
  exactKeys(runtime, ['python', 'unicorn', 'pyelftools', 'files']); assert.ok(typeof runtime.python === 'string' && runtime.python.length);
  assert.equal(runtime.unicorn, '2.1.4'); assert.equal(runtime.pyelftools, '0.33');
  for (const [path, sha256] of Object.entries(runtime.files)) { assert.ok(isAbsolute(path)); hash(sha256); assert.equal(inventory.get(resolve(path))?.sha256, sha256, 'Runtime original full inventory'); }
  assert.deepEqual(n.runtime_before, runtime); assert.deepEqual(n.runtime_after, runtime); assert.equal(n.runtime_unchanged, true);
  assert.deepEqual(n.original, ORIGINAL); admitted(n.original_archive_before, inventory); assert.equal(n.original_archive_before.sha256, ORIGINAL.apk_sha256);
  assert.deepEqual(n.original_archive_after, n.original_archive_before); assert.equal(n.original_unchanged, true);
  const root = dirname(n.original_archive_before.path); assert.equal(resolve(n.original_archive_before.path), resolve(root, 'roomofprey1_64bit_v6.apk'));
  hash(n.driver_sha256); const driverPin = inventory.get(resolve(root, 'tools/rop-audit/rop1_normal_start_cpu.py')); assert.ok(driverPin, 'Original native driver inventory required');
  assert.equal(n.driver_sha256, driverPin.sha256, 'Original native driver pin');
  verifyHostTiming(n.host_timing, root, inventory);
  assert.equal(n.automatic_retry, false); assert.equal(n.game_state_supplied, false); assert.equal(n.initial_call_count, 0);
  assert.equal(n.physical_android_pixel_parity, 'NOT_PROVEN'); assert.equal(n.full_rop1_parity, 'NOT_PROVEN');
  integer(n.completed_ticks, 1, 2550); assert.ok(typeof n.execution_wall_ms === 'number' && Number.isFinite(n.execution_wall_ms) && n.execution_wall_ms >= 0 && n.execution_wall_ms < 120000);
  assert.ok(typeof n.elapsed_wall_ms === 'number' && Number.isFinite(n.elapsed_wall_ms) && n.elapsed_wall_ms >= n.execution_wall_ms, 'Native total elapsed wall time');
  assert.ok(Array.isArray(n.commands) && n.commands.length <= 30000); assert.equal(n.observations.length, n.commands.length);
  assert.ok(n.frames.length > 0 && n.frames.length <= 8192); assert.ok(n.frames.length * 192000 <= 1536 * 1024 * 1024);
  assert.deepEqual(n.capture_coverage, { framebuffers: n.frames.length, uncompressed_bytes: n.frames.length * 192000, all_command_frames_retained: true });
  assert.ok(n.calls.length > 8 && n.calls.length <= 8 + 2550 * 5 + 354 * 2 + 1); assert.ok(n.events.length > 0 && n.events.length <= 40000);
  let command = 0, callCount = 0, frameCount = 0, tick = 0, clock = START, inputCount = 0, clockCount = 0, finalRaw;
  const call = (name, args = []) => { const c = n.commands[command], o = n.observations[command++]; assert.deepEqual(c, { call: name, args });
    exactKeys(o, ['call', 'r0']); assert.equal(o.call, name); uint(o.r0); const r = n.calls[callCount++];
    assert.equal(r.name, name); assert.deepEqual(r.args, args); assert.equal(r.at_ms, clock); assert.equal(r.pc, RETURN);
    assert.equal(r.instruction_limit, 0); assert.equal(r.timeout_ms, 30000); assert.ok(Number.isFinite(r.elapsed_ms) && r.elapsed_ms >= 0);
    uint(r.lr); vector(r.args_at_return, 4); vector(r.stack_tail, 16); assert.equal(r.args_at_return[0], o.r0, 'Native returned r0 register'); return o.r0;
  };
  const capture = label => { checkpoint(budget); const index = command, c = n.commands[command], o = n.observations[command++]; assert.deepEqual(c, { frame: label });
    assert.equal(o.frame, label); assert.deepEqual([o.width, o.height, o.format], [240, 400, 'RGB565LE']); hash(o.sha256);
    assert.ok(typeof o.deflate_base64 === 'string' && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(o.deflate_base64));
    const compressed = Buffer.from(o.deflate_base64, 'base64'); assert.ok(compressed.length > 0 && compressed.length <= 1024 * 1024);
    const inflated = inflateSync(compressed, { maxOutputLength: 192001, info: true }); assert.equal(inflated.engine.bytesWritten, compressed.length, 'Native compressed EOF/no trailing');
    assert.equal(inflated.buffer.length, 192000); assert.equal(digest(inflated.buffer), o.sha256, 'Native raw frame SHA');
    const row = n.frames[frameCount++]; assert.equal(row.index, frameCount - 1); assert.equal(row.label, label); assert.equal(row.frame, tick); assert.equal(row.clock_ms, clock);
    assert.equal(row.command_index, index); assert.equal(row.observation_index, index); assert.equal(row.call_count, callCount); assert.equal(row.sha256, o.sha256);
    if (row.index === n.final.frame_index) finalRaw = Buffer.from(inflated.buffer); return row;
  };
  for (const name of BOOT) call(name); const initial = capture('title-initial'); assert.equal(initial.phase, 'title'); assert.deepEqual(initial.state.owners, OWNERS.title); assert.equal(initial.state.bInGame, 0);
  const inputLabels = ['title-accept', 'main-game-start', 'newgame-fresh', 'fresh-yes'];
  let lastLabel = null, opening = -1, cameraCalls = 0;
  while (command < n.commands.length) {
    const getters = [];
    while (GETTERS.includes(n.commands[command]?.call)) { assert.ok(inputCount >= 4, 'Getters only after fresh confirmation'); const name = n.commands[command].call, value = call(name);
      getters.push({ name, value }); if (name === 'getCameraState') cameraCalls++;
      if (name === 'EventMgr_isSelectPopup' || name === 'getCameraState') assert.equal(value, 0); else assert.ok([0, 1].includes(value));
    }
    let key = false, label;
    if (typeof n.commands[command]?.frame === 'string' && n.commands[command].frame.endsWith('-before-key')) {
      key = true; label = n.commands[command].frame.slice(0, -11); const before = capture(label + '-before-key'), input = n.inputs[inputCount];
      if (inputCount < 4) assert.equal(label, inputLabels[inputCount]); else assert.match(label, /^opening-\d+$/);
      assert.deepEqual(input, { index: inputCount, label, key: 53, frame: tick, clock_ms: clock, before_frame_index: before.index, released_call_index: input.released_call_index });
      if (inputCount === 0) { assert.ok(before.state.main_frame > 9); assert.deepEqual(before.state.owners, OWNERS.title); }
      if (inputCount === 1) { assert.deepEqual(before.state.owners, OWNERS.main); assert.equal(before.state.main_selection, 0); assert.equal(before.state.bInGame, 0); }
      if (inputCount === 2) { assert.deepEqual(before.state.owners, OWNERS.new); assert.equal(before.state.new_selection, 0); }
      if (inputCount === 3) { assert.deepEqual(before.state.owners, OWNERS.confirm); assert.equal(before.state.confirm_selection, 0); assert.equal(before.state.confirm_max, 1); assert.equal(before.state.checkpoint_exists, 0); assert.equal(before.state.map_to_load, -1); }
      call('MainFrame_KeyPressed', [53]); capture(label + '-pressed');
    } else { assert.ok(n.commands[command] && Object.keys(n.commands[command]).length === 1 && 'clock_ms' in n.commands[command], 'No state injection/extra native commands');
      const next = n.commands[command + 2]?.frame; assert.ok(typeof next === 'string' && next.endsWith('-process')); label = next.slice(0, -8);
      assert.match(label, /^(?:title-gate-\d+|main-menu-wait-\d+|new-game-wait-\d+|fresh-confirm-wait-\d+|opening-\d+|first-room-stable)$/);
    }
    const openingIndex = /^opening-(\d+)$/.exec(label); if (openingIndex) { const number = Number(openingIndex[1]); assert.equal(number, opening + 1); opening = number;
      assert.ok(number < 2500); if (key) assert.equal(number % 4, 0);
      if (getters.length) { assert.deepEqual(getters.map(g => g.name), GETTERS.slice(0, 3), 'Event text getters must form one exact triple');
        assert.equal(key, number % 4 === 0 && Boolean(getters[1].value || getters[2].value), 'Original event confirm decision derives from exact getter returns'); }
      else assert.equal(key, false, 'No original text getter evidence means no opening confirmation credit');
    } else if (label === 'first-room-stable') assert.deepEqual(getters, [{ name: 'getCameraState', value: 0 }]);
    else { assert.deepEqual(getters, []); const counter = /-(\d+)$/.exec(label); if (counter) assert.ok(Number(counter[1]) < (label.startsWith('title-gate-') ? 20 : 12)); }
    const clockIndex = command; assert.deepEqual(n.commands[command], { clock_ms: clock + STEP }); clock += STEP; assert.deepEqual(n.observations[command++], { clock_ms: clock });
    assert.deepEqual(n.clock_receipts[clockCount++], { frame: tick, command_index: clockIndex, before_ms: clock - STEP, after_ms: clock, delta_ms: STEP });
    call('MainFrame_Process'); capture(label + '-process'); const renderIndex = callCount; call('MainFrame_Render'); const rendered = capture(label + '-render');
    if (key) { call('MainFrame_KeyReleased', [53]); capture(label + '-released'); assert.equal(n.inputs[inputCount].released_call_index, callCount - 1); inputCount++; }
    lastLabel = label; tick++;
    if (label === 'first-room-stable') { assert.equal(command, n.commands.length, 'Final paint must be last native command'); assert.equal(rendered.index, n.final.frame_index); assert.equal(renderIndex, n.final.call_index); }
  }
  assert.equal(lastLabel, 'first-room-stable'); assert.equal(inputCount, n.inputs.length); assert.ok(inputCount >= 4 && inputCount <= 354);
  assert.equal(cameraCalls, 1);
  assert.equal(clockCount, n.clock_receipts.length); assert.equal(tick, n.completed_ticks); assert.equal(callCount, n.calls.length); assert.equal(frameCount, n.frames.length);
  assert.equal(n.final.frame, tick); assert.equal(n.final.clock_ms, clock); assert.ok(finalRaw); stableNative(n.final.before); stableNative(n.final.after);
  const read = rawReads(n, metadata), hasState = (row, state) => { const key = contextKey(row); assert.ok(read.states.get(key)?.has(JSON.stringify(stateProjection(state))), 'Native state/owners must match complete raw named-read group and original ELF'); };
  for (const frame of n.frames) hasState({ call_index: frame.call_count - 1, frame: frame.frame, phase: frame.phase, clock_ms: frame.clock_ms }, frame.state);
  hasState({ call_index: n.final.call_index, frame: tick, phase: 'first-room-stable', clock_ms: clock }, n.final.after);
  assert.ok([...read.states.entries()].some(([key, values]) => { const [, frame, phase, ms] = JSON.parse(key); return frame === tick - 1 && phase === 'opening' && ms === clock - STEP && values.has(JSON.stringify(stateProjection(n.final.before))); }), 'Before room state must be read before final pulse');
  for (const [i, event] of n.events.entries()) { assert.equal(event.index, i); integer(event.call_index, 0, n.calls.length - 1); assert.equal(event.top_call, n.calls[event.call_index].name); assert.equal(event.clock_ms, n.calls[event.call_index].at_ms);
    integer(event.frame, 0, tick - 1); assert.ok([...Object.keys(PCS), 'GameFrame_Render', 'MenuFrame_Finalize', 'MI_LoadImageAll', 'onMsgLoadMap', 'onMsgMapLoaded', 'LoadFrame_setLoadWhat', 'platform-ad-unavailable'].includes(event.kind));
    const key = contextKey(event) + '\0' + JSON.stringify({ bInGame: event.bInGame, load_what: event.load_what, map_to_load: event.map_to_load, note_title: event.note_title });
    assert.equal(key, read.eventOrder[i]?.key + '\0' + read.eventOrder[i]?.value, 'Ordered native event/read lineage');
    assert.ok(read.events.get(key) > 0, 'Every native event has its four raw reads'); read.events.set(key, read.events.get(key) - 1);
    if (event.kind === 'platform-ad-unavailable') { assert.equal(event.result_signed, -1); assert.equal(event.callback, 'none'); }
    else { integer(event.pc, 0, 0x100000); integer(event.return_to, -0x10000000, 0xffffffff); vector(event.args, 8); }
    if (event.kind in PCS) assert.equal(event.pc, PCS[event.kind]);
    else if (event.kind !== 'platform-ad-unavailable') assert.equal(event.pc, metadata.functions[event.kind].code_offset, 'Actual native event PC names original ELF code entry');
  }
  assert.ok([...read.events.values()].every(count => count === 0), 'No discarded native event-read groups');
  assert.equal(read.eventOrder.length, n.events.length);
  const boundaries = Object.keys(PCS).map(kind => { const rows = n.events.filter(r => r.kind === kind); assert.equal(rows.length, 1); return rows[0]; });
  const [a, b, c] = boundaries; assert.ok(a.index < b.index && b.index < c.index); assert.equal(a.call_index, b.call_index); assert.equal(b.call_index, c.call_index);
  for (const e of boundaries) { assert.equal(e.top_call, 'MainFrame_Process'); assert.equal(e.load_what, 6); assert.equal(e.map_to_load, -1); }
  assert.deepEqual(boundaries.map(e => e.bInGame), [0, 1, 1]); assert.ok(a.note_title[1] !== 0 && b.note_title[1] === 0 && c.note_title[1] !== 0);
  const resources = n.events.filter(e => e.kind === 'MI_LoadImageAll' && e.name === 'p/RMNT' && e.destination === '_imgNoteTitle' && e.index > b.index && e.index < c.index && e.call_index === c.call_index);
  const finalized = n.events.filter(e => e.kind === 'MenuFrame_Finalize'); assert.equal(resources.length, 1); assert.equal(finalized.length, 1);
  assert.equal(finalized[0].return_to, 0x4d794); assert.equal(finalized[0].call_index, a.call_index); assert.ok(finalized[0].index > a.index && finalized[0].index < b.index);
  assert.deepEqual(n.final.after.note_title, c.note_title); assert.deepEqual(n.events.filter(e => e.kind === 'onMsgLoadMap').map(e => e.args[0]), [105, 106, 0]);
  assert.ok(n.events.some(e => e.kind === 'platform-ad-unavailable'));
  assert.deepEqual(n.entry_guard, { status: 'ENTRY_PRECONDITION_OBSERVED', loader_call_index: c.call_index, resource_event_index: resources[0].index, note_title: c.note_title });
  const paints = n.events.filter(e => e.kind === 'GameFrame_Render'); assert.equal(n.paint_receipts.length, paints.length);
  for (const [i, receipt] of n.paint_receipts.entries()) { const event = paints[i]; assert.equal(receipt.index, i); assert.equal(receipt.event_index, event.index);
    assert.equal(receipt.call_index, event.call_index); assert.equal(receipt.frame, event.frame); assert.equal(receipt.clock_ms, event.clock_ms);
    assert.equal(receipt.entry_pc, event.pc); assert.equal(receipt.return_to, event.return_to); assert.equal(event.top_call, 'MainFrame_Render');
    assert.equal(receipt.parent_call_returned, true); assert.equal(receipt.parent_return_pc, RETURN); assert.equal(n.calls[receipt.call_index].pc, RETURN);
    assert.ok(Object.values(OWNERS).some(v => JSON.stringify(v) === JSON.stringify(receipt.owner_at_entry)), 'Known paint-entry owner vector');
    assert.deepEqual(receipt.owner_at_entry, read.eventOrder[event.index].immediate_state?.owners, 'Actual render-entry owner comes from immediate raw read group');
  }
  const selected = n.paint_receipts[n.final.paint_receipt_index]; assert.ok(selected); assert.equal(selected.call_index, n.final.call_index);
  assert.deepEqual(selected.owner_at_entry, OWNERS.room);
  const parent = metadata.functions.MainFrame_Render, returnOffset = selected.return_to - (selected.return_to & 1);
  assert.ok(returnOffset >= parent.code_offset && returnOffset < parent.code_offset + parent.size, 'Actual final GameFrame_Render return address belongs to MainFrame_Render');
  assert.equal(selected.frame, tick - 1); assert.equal(selected.clock_ms, clock); assert.equal(n.frames[n.final.frame_index].label, 'first-room-stable-render');
  return { root, raw: finalRaw, frames: frameCount, calls: callCount, reads: n.reads.length, events: n.events.length, pulses: tick, clock_ms: clock };
}
function verifyWeb(w, root, inventory, directory, budget) {
  assert.equal(w.audit_kind, 'actual-product-module-normal-start-web'); assert.equal(w.status, 'WEB_NORMAL_START_OBSERVED'); assert.equal(w.full_pack_parity, 'NOT_PROVEN');
  assert.deepEqual(w.limits, WEB_LIMITS); assert.deepEqual(w.errors, []); assert.ok(!w.error && !w.failure && !w.cleanup_error); assert.equal(w.cleanup.error, null); assert.deepEqual(w.cleanup.errors, []);
  for (const field of ['pending_raf', 'pending_paint', 'pending_decode', 'wall_timers']) assert.equal(w.cleanup[field], 0); assert.equal(w.cleanup.realm_closed, true);
  assert.equal(w.cleanup.restored_forwarding_observers, 4, 'Exactly the renderer and three core forwarding observers must be restored');
  hash(w.dom.html_sha256); const htmlPin = inventory.get(resolve(root, 'public/index.html')); assert.ok(htmlPin, 'Original HTML inventory required');
  assert.equal(w.dom.html_sha256, htmlPin.sha256, 'Original HTML pin');
  const html = { path: htmlPin.path, bytes: Buffer.byteLength(w.dom.html_source ?? ''), sha256: w.dom.html_sha256, source: w.dom.html_source };
  sourceBytes(html, inventory, 1024 * 1024); assert.deepEqual(w.dom.ids, staticHtml(html.source));
  assert.deepEqual(w.dom.limits, ['Static CPU DOM, not browser HTML/CSS/GPU/OS proof']);
  const modules = new Map(); let observer = 0;
  assert.ok(Array.isArray(w.modules) && w.modules.length > 0 && w.modules.length <= 1024);
  const observerEntries = w.modules.filter(m => m.observer_appended === true); assert.equal(observerEntries.length, 1);
  const sourceRoot = resolve(root, 'src'), entry = resolve(observerEntries[0].path);
  const entryRelative = normalSourceRelative(entry, sourceRoot);
  assert.ok(isNormalObserverEntryPath(entryRelative), 'Observer-bearing entry must be app.js or packs/rop1/index.js');
  const legacyEntry = entryRelative !== 'packs/rop1/index.js';
  for (const m of w.modules) { checkpoint(budget); assert.ok(inside(sourceRoot, resolve(m.path)) && /\.js$/.test(m.path));
    assert.equal(m.identifier, pathToFileURL(resolve(m.path)).href); assert.ok(!modules.has(m.identifier));
    sourceBytes(m, inventory, NORMAL_SOURCE_MODULE_LIMIT_BYTES); assert.equal(typeof m.observer_appended, 'boolean');
    const app = resolve(m.path) === entry; assert.equal(m.observer_appended, app, 'Only the observer-bearing entry gets the exact read-only suffix');
    if (app) { observer++; assert.ok(!m.source.includes('__ropAuditReadOnlyOwnerReferences')); }
    assert.equal(digest(m.source + (app ? (legacyEntry ? NORMAL_APP_OBSERVER : NORMAL_PACK_OBSERVER) : '')), m.compiled_sha256, 'Exact original source prefix/read-only suffix');
    assert.deepEqual(m.sites, clockSites(m.source), 'Clock site AST must be independently reconstructed'); modules.set(m.identifier, m);
  }
  assert.equal(observer, 1);
  const app = modules.get(pathToFileURL(entry).href);
  const packRows = [...modules.values()].map(m => ({ path: normalSourceRelative(m.path, sourceRoot), bytes: m.bytes, sha256: m.sha256 }))
    .filter(row => isNormalPackSourcePath(row.path));
  if (legacyEntry) {
    validateNormalObserver(app.source); validateNormalAppClosure(app.source, w.app_closure);
    assert.equal(w.app_closure_use, 'SOURCE_METADATA_ONLY_FULL_ORIGINAL_APP_MODULE_EXECUTED_WITH_READ_ONLY_OBSERVER_SUFFIX');
  } else {
    assert.equal(w.app_closure_use, NORMAL_PACK_CLOSURE_USE); validateNormalPackSourceClosure(w.app_closure, packRows);
  }
  const edges = new Map();
  for (const m of modules.values()) { checkpoint(budget); const ast = parse(m.source, { ecmaVersion: 'latest', sourceType: 'module' }), imports = [];
    for (const statement of ast.body) if (statement.type === 'ImportDeclaration' || statement.type === 'ExportAllDeclaration' || statement.type === 'ExportNamedDeclaration' && statement.source) {
      const specifier = statement.source.value; assert.ok(typeof specifier === 'string' && /^\.\.?\//.test(specifier), 'Only local relative static product imports');
      const path = resolve(dirname(m.path), specifier); assert.ok(inside(resolve(root, 'src'), path) && /\.js$/.test(path), 'Static module import escapes admitted src');
      const id = pathToFileURL(path).href; assert.ok(modules.has(id), 'Missing complete static import/re-export module closure'); imports.push(id);
    } edges.set(m.identifier, imports);
  }
  const reachable = new Set(), visit = id => { if (reachable.has(id)) return; reachable.add(id); for (const next of edges.get(id)) visit(next); };
  visit(pathToFileURL(entry).href);
  // This registered first-room profile contains no runtime-only module load.
  assert.equal(reachable.size, modules.size, 'Every compiled module belongs to the complete static entry graph');
  let clock = START, advances = 0, reads = 0, compiled = 0, context = null; const seenModules = new Set(), scripts = new Map();
  assert.ok(Array.isArray(w.clock_ledger) && w.clock_ledger.length <= 200000);
  for (const [index, row] of w.clock_ledger.entries()) { checkpoint(budget); assert.equal(row.index, index);
    if (row.kind === 'clock-advance') { assert.equal(row.previous, clock); assert.equal(row.value, clock + STEP); clock = row.value; advances++; }
    assert.equal(row.clock_ms, clock, 'Realm ledger current logical clock');
    if (row.kind === 'module-compiled') { const m = modules.get(row.identifier); assert.ok(m && !seenModules.has(row.identifier)); seenModules.add(row.identifier); compiled++;
      for (const field of ['path', 'identifier', 'bytes', 'sha256', 'compiled_sha256', 'observer_appended', 'sites']) assert.deepEqual(row[field], m[field]); assert.equal(row.original_prefix_exact, true);
    } else if (row.kind === 'clock-read') { reads++; const m = modules.get(row.identifier); assert.ok(m && seenModules.has(row.identifier));
      assert.ok(['Date', 'performance'].includes(row.clock_kind)); assert.equal(row.value, clock); assert.equal(row.source_sha256, m.sha256); assert.equal(row.compiled_sha256, m.compiled_sha256);
      assert.ok(m.sites.some(site => JSON.stringify(site) === JSON.stringify(row.site) && site.kind === row.clock_kind && site.async === false), 'Clock read must name admitted synchronous exact AST site');
      assert.ok(typeof row.script_id === 'string' && /^\d+$/.test(row.script_id)); integer(row.execution_context_id, 1);
      if (context === null) context = row.execution_context_id; assert.equal(row.execution_context_id, context, 'Single private recorded VM context');
      if (!scripts.has(row.identifier)) scripts.set(row.identifier, row.script_id); assert.equal(scripts.get(row.identifier), row.script_id);
      for (const [identifier, script] of scripts) if (identifier !== row.identifier) assert.notEqual(script, row.script_id, 'Distinct compiled module scripts');
    } else if (row.kind === 'wall-timer-registered') assert.ok(Number.isFinite(row.milliseconds) && row.milliseconds >= 0);
    else assert.equal(row.kind, 'clock-advance', 'Unknown/denied realm clock ledger event');
  }
  assert.equal(compiled, modules.size); assert.equal(w.clock.modules, modules.size); assert.equal(w.clock.reads, reads); assert.equal(w.clock.denied, 0);
  assert.equal(w.clock.clock_ms, clock); assert.equal(w.clock.logical_ms, STEP * advances); assert.equal(w.clock.closed, false);
  assert.equal(w.clock.security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX'); assert.equal(w.clock.async_clock_ownership, 'LEXICAL_ASYNC_SITES_DENIED_HELPER_AFTER_AWAIT_NOT_PROVEN'); assert.equal(w.clock.physical_clock_parity, 'NOT_PROVEN');
  assert.ok(reads > 0, 'Observed exact logical clock reads required'); assert.ok(advances > 0 && advances <= 2550);
  webAssets(w, root, inventory);
  assert.ok(Array.isArray(w.cleanup.steps)); assert.deepEqual(w.cleanup.steps.map(row => row.phase), WEB_CLEANUP, 'Complete positive normal cleanup phases');
  for (const row of w.cleanup.steps) { exactKeys(row, ['phase', 'ok', 'clock_ms']); assert.equal(row.ok, true, 'Positive cleanup step'); assert.equal(row.clock_ms, clock); }
  integer(w.summary.pulses, 1, 2550); assert.equal(w.summary.pulses, advances); assert.equal(w.summary.session_generations, 1);
  assert.equal(w.summary.source_normalization, 'NONE'); assert.equal(w.summary.boot, 'ACTUAL_MODULE_ENTRY'); assert.equal(w.summary.source_body_rewriting, 'NONE_READ_ONLY_OBSERVER_APPENDED');
  assert.equal(w.summary.room_paint, 'FRESH_CAUSAL_SAME_OWNER_SESSION_REQUEST'); assert.equal(w.summary.physical_parity, 'NOT_PROVEN');
  assert.ok(w.inputs.length >= 8 && w.inputs.length <= 512 && w.inputs.length % 2 === 0); assert.equal(w.summary.input_pairs, w.inputs.length / 2);
  const labels = ['title-accept', 'main-start', 'new-fresh', 'fresh-yes'];
  for (let i = 0; i < w.inputs.length; i += 2) { const down = w.inputs[i], up = w.inputs[i + 1], pair = i / 2 + 1;
    assert.equal(down.index, i); assert.equal(up.index, i + 1); assert.equal(down.pair, pair); assert.equal(up.pair, pair); assert.equal(down.type, 'keydown'); assert.equal(up.type, 'keyup');
    assert.equal(down.label, up.label); if (pair <= 4) assert.equal(down.label, labels[pair - 1]); else assert.match(down.label, /^opening-confirm-\d+$/);
    for (const input of [down, up]) { assert.equal(input.key, 'Enter'); assert.equal(input.code, 'Enter'); integer(input.clock_ms, START, clock); assert.equal((input.clock_ms - START) % STEP, 0);
      assert.ok(input.target && input.active_after && input.original_target_after); assert.equal(typeof input.defaultPrevented, 'boolean'); assert.equal(typeof input.default_activation.activated, 'boolean'); }
    focusedInputSemantics(down); focusedInputSemantics(up);
    assert.equal(up.clock_ms, down.clock_ms + STEP); if (i) assert.ok(down.clock_ms >= w.inputs[i - 1].clock_ms);
  }
  const pending = new Map(), allocatedIds = new Set(); let scheduled = 0, lifecycleClock = START, realmIndex = 0, activePulse = null, closed = false;
  const mapEvents = [], didRender = [], published = [], keyboard = [], scheduledEvents = [];
  const realmKinds = ['module-compiled', 'clock-read', 'clock-advance', 'wall-timer-registered'];
  const otherKinds = ['platform-dom', 'excluded-audio-device', 'excluded-vibration-device', 'isolated-storage-read', 'isolated-storage-write', 'isolated-storage-remove', 'console-warning'];
  assert.ok(w.lifecycle.length > 0 && w.lifecycle.length <= 200000);
  for (const [ordinal, event] of w.lifecycle.entries()) { assert.equal(closed, false, 'No lifecycle activity after realm closed'); integer(event.clock_ms, START, clock); assert.equal((event.clock_ms - START) % STEP, 0);
    assert.ok(['setup', 'actual-module-boot', 'opening', 'first-stable-room', 'title-accept', 'main-start', 'new-fresh', 'fresh-yes'].includes(event.stage) || /^opening-confirm-\d+$/.test(event.stage), 'Registered normal lifecycle stage');
    if (realmKinds.includes(event.kind)) {
      const row = w.clock_ledger[realmIndex++]; assert.ok(row); for (const key of Object.keys(row)) assert.deepEqual(event[key], row[key], 'Lifecycle must mirror complete admitted clock ledger in order');
      if (event.kind === 'clock-advance') { assert.equal(activePulse, null, 'Previous actual scheduled pulse must finish'); assert.equal(event.previous, lifecycleClock);
        lifecycleClock = event.value; activePulse = { clock_ms: lifecycleClock, started: [...pending.keys()], ran: [], cancelled: [] }; }
    }
    assert.equal(event.clock_ms, lifecycleClock, 'Every lifecycle event belongs to current monotone logical pulse');
    if (event.kind === 'raf-request') { integer(event.id, 1); assert.equal(event.role, 'app'); assert.ok(!allocatedIds.has(event.id), 'RAF identifiers may never be reused'); allocatedIds.add(event.id); pending.set(event.id, event.role); }
    else if (event.kind === 'raf-cancel') { integer(event.id, 1); assert.equal(event.role, pending.get(event.id) ?? null);
      if (activePulse?.started.includes(event.id) && !activePulse.ran.some(r => r.id === event.id)) activePulse.cancelled.push(event.id); pending.delete(event.id); }
    else if (event.kind === 'raf-callback') { assert.ok(activePulse && activePulse.started.includes(event.id), 'Callback must originate from actual pending pulse snapshot');
      assert.equal(pending.get(event.id), event.role); assert.ok(!activePulse.ran.some(r => r.id === event.id)); pending.delete(event.id); activePulse.ran.push({ id: event.id, role: event.role }); }
    else if (event.kind === 'scheduled-product-raf') { scheduled++; scheduledEvents.push(event); const e = event.executed; assert.equal(event.clock_ms, START + STEP * scheduled); assert.equal(e.clock_ms, event.clock_ms);
      assert.ok(activePulse); assert.deepEqual(e.started, activePulse.started, 'Scheduled started IDs must match actual pending RAF snapshot'); assert.equal(e.started.length, 1);
      assert.deepEqual(e.ran, activePulse.ran, 'Scheduled ran IDs must match actual RAF callbacks'); assert.deepEqual(e.ran, [{ id: e.started[0], role: 'app' }]);
      assert.deepEqual(e.cancelled, activePulse.cancelled); assert.deepEqual(e.cancelled, []);
      assert.deepEqual(e.pending, [...pending].map(([id, role]) => ({ id, role }))); assert.equal(e.pending.length, 1); activePulse = null; }
    else if (event.kind === 'actual-map-entered') mapEvents.push(event.map);
    else if (event.kind === 'actual-core-didRender') { assert.deepEqual(event.args, []); didRender.push({ ...event, ordinal }); }
    else if (event.kind === 'live-session-published') published.push(event.session_id);
    else if (event.kind === 'actual-focused-key') { assert.ok(['keyboard-before', 'keyboard-after', 'default-enter-click-before', 'default-enter-click-after'].includes(event.phase)); if (event.phase === 'keyboard-after') keyboard.push(event); }
    else if (event.kind === 'actual-core-enterMap') { assert.ok(Array.isArray(event.args) && event.args.length === 1 && [105, 106, 0].includes(event.args[0])); }
    else if (event.kind === 'realm-closed') { assert.equal(event.stage, 'first-stable-room'); assert.equal(event.index, w.clock_ledger.length); closed = true; }
    else assert.ok(realmKinds.includes(event.kind) || otherKinds.includes(event.kind), 'Unregistered normal lifecycle kind');
  }
  assert.equal(realmIndex, w.clock_ledger.length, 'No omitted lifecycle clock receipts'); assert.equal(activePulse, null); assert.equal(lifecycleClock, clock);
  assert.equal(scheduled, advances); assert.deepEqual(mapEvents, [105, 106, 0]); assert.deepEqual(published, [1]); assert.equal(closed, true, 'Positive realm close event required');
  assert.equal(pending.size, 1, 'One actual app RAF exists before positively recorded host queue clear'); assert.equal([...pending.values()][0], 'app');
  assert.equal(keyboard.length, w.inputs.length, 'Every focused input has exactly one actual keyboard-after receipt');
  for (const [index, input] of w.inputs.entries()) { const event = keyboard[index]; assert.equal(event.stage, input.label); assert.equal(event.clock_ms, input.clock_ms);
    for (const field of ['type', 'key', 'code', 'target', 'active_after', 'original_target_after', 'defaultPrevented', 'default_activation']) assert.deepEqual(event[field], input[field], 'Focused input exactly matches actual keyboard-after receipt'); }
  assert.ok(w.instructions.length > 0 && w.instructions.length <= 200000);
  for (const [index, instruction] of w.instructions.entries()) { assert.equal(instruction.index, index); integer(instruction.clock_ms, START, clock); integer(instruction.opcode, 0, 255);
    integer(instruction.offset); integer(instruction.map, 0, 255); assert.ok(Array.isArray(instruction.operands) && instruction.operands.every(Number.isSafeInteger)); }
  const receipts = w.receipts; assert.ok(receipts.length > 0 && receipts.length <= 4096);
  verifyRenderObservationOrder(receipts, w.rows);
  for (const [index, receipt] of receipts.entries()) { assert.equal(receipt.index, index); assert.equal(receipt.kind, 'renderer-request'); integer(receipt.request, 1);
    assert.ok(['title', 'scene'].includes(receipt.screen)); assert.ok(['painted', 'stale'].includes(receipt.status)); assert.equal(typeof receipt.causal_current, 'boolean');
    integer(receipt.clock_ms, START, clock); integer(receipt.completed_clock_ms, receipt.clock_ms, clock);
    if (receipt.causal_current) { assert.equal(receipt.post_request, receipt.request); assert.equal(receipt.post_session_id, receipt.session_id); assert.equal(receipt.post_map_id, receipt.map_id); }
    assert.equal(typeof receipt.raw_result === 'string' ? receipt.raw_result : receipt.raw_result.status, receipt.status);
  }
  assert.ok(w.rows.length > 0 && w.rows.length < 4096); assert.equal(w.summary.frames, w.rows.length); assert.equal(w.rows[0].label, 'boot-surface');
  captureSequence(w, advances, scheduledEvents);
  const images = new Map(), decodedRows = []; let previousPulse = 0;
  for (const [index, row] of w.rows.entries()) { checkpoint(budget); assert.equal(row.index, index); integer(row.pulse, previousPulse, advances); previousPulse = row.pulse;
    assert.equal(row.clock_ms, START + STEP * row.pulse); assert.ok(['splash', 'title', 'game'].includes(row.screen)); assert.equal(row.canvas_hidden, false);
    integer(row.request, 1); const file = saved(budget, directory, row.image, 8 * 1024 * 1024), decoded = png(budget, file.bytes);
    assert.deepEqual([decoded.width, decoded.height], [240, 400]); assert.equal(digest(decoded.rgba), row.rgba_sha256); assert.equal(digest(words(decoded.rgba)), row.rgb565_sha256);
    const imageKey = resolve(row.image.path); if (images.has(imageKey)) assert.deepEqual(row.image, images.get(imageKey)); else images.set(imageKey, row.image);
    const candidates = receipts.filter(r => r.status === 'painted' && r.causal_current && r.request === row.request && r.session_id === row.session_id && r.screen === (row.screen === 'game' ? 'scene' : row.screen) && r.completed_clock_ms <= row.clock_ms && completedBeforeObservation(r, row));
    const observed = candidates.at(-1);
    assert.equal(row.observed_renderer_receipt, observed?.index ?? null, 'Exact latest completed weak renderer correlation');
    if (row.observed_renderer_receipt !== null) { integer(row.observed_renderer_receipt, 0, receipts.length - 1); const r = receipts[row.observed_renderer_receipt];
      assert.equal(r.status, 'painted'); assert.equal(r.causal_current, true); assert.equal(r.request, row.request); assert.equal(r.session_id, row.session_id);
      assert.equal(r.screen, row.screen === 'game' ? 'scene' : row.screen); assert.ok(r.completed_clock_ms <= row.clock_ms && completedBeforeObservation(r, row), 'Observed paint must already have completed before this capture'); }
    const latest = row.stage === 'first-stable-room' && row.screen === 'game' && row.snapshot?.mapId === 0 && !row.menu_open && !row.secondary
      && row.pending_actions === 0 && !row.paint_busy && observed?.map_id === 0 && observed.session_id === 1 && observed.completed_clock_ms === row.clock_ms ? observed : null;
    assert.equal(row.latest_renderer_receipt, latest?.index ?? null);
    if (latest) assert.equal(row.observed_renderer_receipt, latest.index);
    assert.equal(row.pixel_credit, latest ? 'CAUSAL_CURRENT_RENDERER_RECEIPT' : 'SURFACE_OBSERVATION_ONLY'); decodedRows.push(decoded);
  }
  assert.deepEqual(w.png_files, [...images.values()], 'Complete deduplicated saved PNG inventory');
  const last = w.rows.at(-1); assert.equal(last.label, 'first-stable-room'); assert.equal(last.screen, 'game'); assert.equal(last.session_id, 1); assert.equal(last.clock_ms, clock);
  assert.equal(w.rows.at(-2).label, 'first-stable-room-scheduled'); assert.equal(w.rows.at(-2).pulse, advances); assert.deepEqual(w.summary.first_stable_room, last);
  const surface = row => Object.fromEntries(Object.entries(row).filter(([key]) => !['index', 'label', 'observation_order'].includes(key)));
  assert.deepEqual(surface(last), surface(w.rows.at(-2)), 'Final capture has no intervening input or RAF');
  const s = last.snapshot; assert.equal(s.mapId, 0); assert.equal(s.error, null); assert.equal(s.wait, null); assert.deepEqual(s.queue, []); assert.equal(s.cursorCameraTarget, null);
  assert.equal(last.menu_open, false); assert.equal(last.secondary, null); assert.equal(last.pending_actions, 0); assert.equal(last.paint_busy, false);
  assert.equal(last.pixel_credit, 'CAUSAL_CURRENT_RENDERER_RECEIPT'); const receipt = receipts[last.latest_renderer_receipt]; assert.ok(receipt);
  assert.equal(receipt.screen, 'scene'); assert.equal(receipt.map_id, 0); assert.equal(receipt.session_id, 1); assert.equal(receipt.clock_ms, clock);
  assert.equal(receipt.completed_clock_ms, clock); assert.equal(receipt.status, 'painted'); assert.equal(receipt.causal_current, true);
  assert.ok(didRender.some(e => e.map === 0 && e.session_id === 1 && e.clock_ms === clock && e.stage === 'first-stable-room'), 'Actual final same-session core didRender journal required');
  return { final: last, rgba: decodedRows.at(-1).rgba, rows: w.rows.length, pngs: images.size, modules: modules.size, reads, pulses: advances, clock_ms: clock };
}

/** Re-derive only saved finite normal-start evidence; never trust worker verdicts. */
export function verifyNormalRouteEvidence(result, directory, pictures, budget = createEvidenceBudget(), { expectedRuntime, source, manifestPins } = {}) {
  if (result.audit_kind !== 'actual-normal-first-room-semantic-boundary') return { applicable: false, all_frames_independently_verified: false };
  checkpoint(budget); sourceSeal(source); assert.deepEqual(result.source_before, source); assert.deepEqual(result.source_after, source); assert.equal(result.source_sealed, true);
  assert.ok(['CHECKED_DOMAINS_MATCH', 'DIFFERENCES_FOUND'].includes(result.status)); assert.deepEqual(result.failures, []); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  const inventory = manifestIndex(manifestPins), nativeFile = saved(budget, directory, result.native_artifact, 256 * 1024 * 1024), webFile = saved(budget, directory, result.web_artifact, 128 * 1024 * 1024);
  admitted(result.original_guest_admission_pin, inventory); assert.equal(result.original_guest_admission_pin.sha256, ORIGINAL.guest_sha256, 'Original pinned Pack1 ARM ELF identity');
  const guest = saved(budget, directory, result.original_guest_artifact, 4 * 1024 * 1024); assert.equal(guest.pin.sha256, result.original_guest_admission_pin.sha256);
  assert.equal(guest.pin.bytes, result.original_guest_admission_pin.bytes); const metadata = deriveNormalNativeSymbols(guest.bytes); assert.equal(metadata.guest_sha256, ORIGINAL.guest_sha256);
  assert.equal(metadata.guest_bytes, guest.pin.bytes); assert.equal(metadata.base, 0x10000000);
  const webText = webFile.bytes.toString('utf8'); assert.ok(Buffer.from(webText).equals(webFile.bytes), 'Saved web artifact exact UTF8');
  const native = JSON.parse(nativeFile.bytes), web = JSON.parse(webText), n = verifyNative(native, source, expectedRuntime, inventory, budget, metadata);
  assert.equal(result.canvas_runtime_unchanged, true); const runtimeFiles = canvasInventory(result.canvas_runtime_before, result.canvas_runtime_after, inventory, n.root);
  const w = verifyWeb(web, n.root, inventory, directory, budget);
  assert.equal(result.native_terminal.exit_code, 0); assert.equal(result.native_terminal.signal, null); assert.equal(result.native_terminal.error, null);
  assert.equal(result.native_terminal.overflow, false); assert.equal(result.native_terminal.timeout, false); assert.equal(result.native_terminal.full_raw, true);
  const stdout = saved(budget, directory, result.native_terminal.raw.stdout, 4 * 1024 * 1024);
  saved(budget, directory, result.native_terminal.raw.stderr, 4 * 1024 * 1024);
  const text = stdout.bytes.toString('utf8'); assert.ok(Buffer.from(text).equals(stdout.bytes), 'Native stdout exact UTF8');
  const announcement = JSON.parse(text); assert.deepEqual(announcement, { status: native.status, error: null, frames: n.frames,
    ticks: n.pulses, output: nativeFile.path, sha256: nativeFile.pin.sha256 }, 'Native stdout binds complete raw artifact');
  assert.equal(result.screenshots.length, 1); const shot = result.screenshots[0]; assert.equal(shot.index, 0); assert.equal(shot.label, 'first-stable-room');
  const nativePng = saved(budget, directory, { path: shot.original, bytes: shot.original_bytes, sha256: shot.original_sha256 }, 8 * 1024 * 1024);
  const webPng = saved(budget, directory, { path: shot.web, bytes: shot.web_bytes, sha256: shot.web_sha256 }, 8 * 1024 * 1024);
  assert.deepEqual([shot.web, shot.web_sha256, shot.web_bytes], [w.final.image.path, w.final.image.sha256, w.final.image.bytes]);
  const a = png(budget, nativePng.bytes), b = png(budget, webPng.bytes); assert.deepEqual([a.width, a.height, b.width, b.height], [240, 400, 240, 400]);
  assert.ok(a.rgba.equals(unpack565(n.raw)), 'Original PNG must export exact raw native RGB565'); assert.ok(b.rgba.equals(w.rgba), 'Web PNG must be the actual final row');
  let primaryDifference = 0, nonOpaque = 0; const webWords = words(w.rgba);
  for (let p = 0; p < 96000; p++) { if (n.raw.readUInt16LE(p * 2) !== webWords.readUInt16LE(p * 2)) primaryDifference++; if (w.rgba[p * 4 + 3] !== 255) nonOpaque++; }
  const exported = pixelDifference(a.rgba, b.rgba), status = primaryDifference || nonOpaque || exported.rgba_different_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH';
  assert.equal(result.status, status, 'Worker result must agree with independently rederived pixels');
  assert.deepEqual(result.summary, { semantic_pairs: 1, rgb565: compareRaw565(n.raw, w.rgba), exported_rgba_control: exported,
    native_captures_retained: n.frames, web_captures_retained: w.rows, web_saved_pngs: w.pngs, native_pulses: n.pulses, web_pulses: w.pulses,
    native_clock_ms: n.clock_ms, web_clock_ms: w.clock_ms, native_inputs: native.inputs.length, web_inputs: web.inputs.length / 2,
    clock_lanes: 'DISTINCT_NO_ALIGNMENT_OR_EQUAL_INPUT_CLAIM', first_room_paint: 'BOTH_ACTUALLY_RENDERED_AFTER_STABLE_ROOM_ENTRY',
    exported_rgba_vs_android: 'NOT_PROVEN', full_game_behavior: 'NOT_PROVEN' }, 'User-visible summary must equal independent raw derivation');
  assert.equal(pictures.verified_png_pairs, 1); assert.equal(pictures.shots.length, 1); assert.equal(pictures.shots[0].native, nativePng.path); assert.equal(pictures.shots[0].web, webPng.path);
  for (const key of Object.keys(exported)) assert.equal(pictures.shots[0][key], exported[key]); checkpoint(budget);
  return { applicable: true, status: 'SAVED_NORMAL_BOUNDARY_VERIFIED', rederived_result_status: status, semantic_pairs: 1,
    native_raw_frames_verified: n.frames, native_raw_frame_bytes_verified: n.frames * 192000, native_calls_verified: n.calls, native_named_read_receipts_verified: n.reads,
    native_event_receipts_verified: n.events, web_png_rows_verified: w.rows, web_unique_pngs_verified: w.pngs,
    source_modules_verified: w.modules, recorded_clock_reads_verified: w.reads, canvas_admitted_files_verified: runtimeFiles, native_pulses: n.pulses, web_pulses: w.pulses,
    primary_rgb565: { different_pixels: primaryDifference, non_opaque_web_pixels: nonOpaque, native_sha256: digest(n.raw), web_rgb565_sha256: digest(webWords) },
    exported_rgba_control: exported, all_frames_independently_verified: false, declared_saved_raw_native_frames_and_web_png_rows_verified: true,
    native_named_state: 'OWNER_SYMBOLS_REDERIVED_FROM_PINNED_ORIGINAL_ELF_AND_CONTIGUOUS_RAW_READS', native_numeric_state_projection: 'RECONSTRUCTED_FROM_CONTIGUOUS_RAW_READS',
    clock_site_context_binding: 'SAVED_INSPECTOR_SCRIPT_CONTEXT_HASH_RECEIPTS_VERIFIED_NOT_LIVE_REEXECUTED',
    web_didRender_owner_binding: 'ACTUAL_CALL_JOURNAL_SAME_CLOCK_MAP_SESSION_REQUEST_NOT_STORED_ON_EVENT',
    security_sandbox: 'NOT_PROVEN_NOT_SECURITY_SANDBOX', physical_android_rgba: 'NOT_PROVEN', physical_browser_pixel_parity: 'NOT_PROVEN', full_rop1_parity: 'NOT_PROVEN',
    unmatched_semantic_lanes: ['Native BOOT8 bypasses Java splash; web executes static HTML/module startup.',
      'Normal native and web pulses, input schedules, clocks and intermediate frames are distinct; only independently earned final stable room is paired.',
      'Exact native ELF owner/hook symbol mapping is re-parsed; dynamic reads/CPU call receipts remain stored worker observations, not a fresh native execution.',
      'Actual-core didRender events include session but omit request/renderer-call identifiers; no stronger same-call identity claim.',
      'Later story, minigames, outcomes, reentry, ending, OS input, audio, storage and physical GPU/CSS remain outside this finite evidence.'],
    original_guest_metadata: { schema: metadata.schema, sha256: metadata.guest_sha256, bytes: metadata.guest_bytes, functions: Object.keys(metadata.functions).length, globals: Object.keys(metadata.globals).length },
    pins: [nativeFile.pin, webFile.pin, guest.pin, nativePng.pin, webPng.pin] };
}
