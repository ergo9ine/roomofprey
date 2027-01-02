// Saved web-only boot diagnostics. Imports parse/decode bytes; no game, Canvas,
// native oracle, browser, VM evaluation or current installed-runtime probe runs.
import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { createEvidenceBudget, containedFile, readEvidence, digest, decodePng } from './rop1-parity-evidence.mjs';
import { clockSites, NORMAL_APP_OBSERVER, NORMAL_EARNED_APP_OBSERVER, NORMAL_EARNED_PACK_OBSERVER, NORMAL_PACK_OBSERVER,
  NORMAL_PACK_CLOSURE_USE, isNormalObserverEntryPath, isNormalPackSourcePath, normalProjectRootOf,
  normalSourceRelative, validateNormalObserver, validateNormalPackSourceClosure } from './rop1-normal-realm.mjs';
import { deriveNormalMiniClockSites } from './rop1-normal-mini-clock.mjs';
import { validateNormalAppClosure } from './rop1-normal-app-closure.mjs';
import { verifyRenderObservationOrder, completedBeforeObservation } from './rop1-render-observation-order.mjs';
import { NORMAL_SOURCE_MODULE_LIMIT_BYTES } from './rop1-normal-source-limit.mjs';
import { assertNormalHtmlScripts } from './rop1-normal-html-script.mjs';

const START = 100000, STEP = 55;
const LIMITS = Object.freeze({ start_ms: START, pulse_ms: STEP, max_pulses: 96, max_inputs: 0, max_rows: 128,
  title_budget: 96, opening_budget: 0, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 30000 });
const CLOSURE_USE = 'SOURCE_METADATA_ONLY_FULL_ORIGINAL_APP_MODULE_EXECUTED_WITH_READ_ONLY_OBSERVER_SUFFIX';
const CLEANUP = ['retain-realm-ledger', ...Array.from({ length: 4 }, (_, i) => 'restore-forwarding-' + i),
  'unmount-title', 'unmount-secondary', 'clear-raf', 'close-realm', 'restore-raster-environment'];
const JSON_NAMES = ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text'];
const hash = value => { assert.equal(typeof value, 'string'); assert.match(value, /^[0-9a-f]{64}$/); };
const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => assert.ok(Number.isSafeInteger(value) && value >= min && value <= max);
const inside = (base, path) => { const r = relative(base, path); return r !== '' && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep); };
const exactKeys = (value, keys) => assert.deepEqual(Object.keys(value).sort(), [...keys].sort());
function checkpoint(budget) { assert.ok(Date.now() - budget.started <= budget.limits.wall_ms, 'Saved verification time budget'); }
function sourceSeal(source) {
  assert.ok(source); exactKeys(source, ['fingerprint', 'version', 'pack', 'head', 'tracked_diff_sha256', 'untracked_sha256',
    'untracked_files', 'ignored_inputs_sha256', 'ignored_input_files']);
  assert.equal(source.version, 1); assert.equal(source.pack, 1); assert.match(source.head, /^[0-9a-f]{40}$/);
  for (const key of ['fingerprint', 'tracked_diff_sha256', 'untracked_sha256', 'ignored_inputs_sha256']) hash(source[key]);
  assert.ok(Array.isArray(source.untracked_files) && source.untracked_files.every(p => typeof p === 'string')); integer(source.ignored_input_files);
}
function inventoryOf(pins) {
  assert.ok(Array.isArray(pins) && pins.length > 0); const inventory = new Map();
  for (const pin of pins) { assert.ok(pin && isAbsolute(pin.path)); integer(pin.bytes); hash(pin.sha256);
    const path = resolve(pin.path); assert.ok(!inventory.has(path), 'Duplicate admitted manifest path'); inventory.set(path, pin); }
  return inventory;
}
function admitted(pin, inventory) {
  assert.ok(pin && isAbsolute(pin.path)); integer(pin.bytes); hash(pin.sha256);
  const original = inventory.get(resolve(pin.path)); assert.ok(original, 'Original admission inventory required');
  assert.deepEqual([pin.bytes, pin.sha256], [original.bytes, original.sha256], 'Original admission pin differs');
}
function sourceBytes(row, inventory, cap) {
  admitted(row, inventory); assert.equal(typeof row.source, 'string');
  const bytes = Buffer.from(row.source); assert.ok(bytes.length > 0 && bytes.length <= cap);
  assert.equal(bytes.toString('utf8'), row.source, 'Saved source must roundtrip exact UTF8');
  assert.equal(bytes.length, row.bytes); assert.equal(digest(bytes), row.sha256, 'Saved exact UTF8 source pin'); return bytes;
}
function saved(budget, directory, pin, cap) {
  checkpoint(budget); assert.ok(pin && isAbsolute(pin.path)); integer(pin.bytes, 1, cap); hash(pin.sha256);
  const path = containedFile(directory, pin.path);
  if (!budget.files.has(path)) { const size = lstatSync(path).size;
    assert.ok(budget.files.size < budget.limits.files && budget.raw_bytes + size <= budget.limits.raw_bytes, 'Saved evidence cumulative cap');
    budget.files.set(path, size); budget.raw_bytes += size; }
  const file = readEvidence(directory, path, pin.sha256, cap); assert.equal(file.bytes.length, pin.bytes); checkpoint(budget); return file;
}
function png(budget, bytes) {
  checkpoint(budget); const key = digest(bytes), cached = budget.decoded.get(key);
  if (cached) { budget.decode_cache_hits++; return cached; }
  assert.ok(bytes.length >= 24); const size = bytes.readUInt32BE(16) * bytes.readUInt32BE(20) * 4;
  assert.ok(Number.isSafeInteger(size) && budget.decoded_bytes + size <= budget.limits.decoded_bytes, 'Saved decoded-byte cap');
  const value = decodePng(bytes); checkpoint(budget); budget.decoded_bytes += size; budget.decoded.set(key, value); return value;
}
function words(rgba) {
  assert.equal(rgba.length, 384000); const out = Buffer.alloc(192000);
  for (let p = 0; p < 96000; p++) out.writeUInt16LE((rgba[p * 4] >> 3) << 11 | (rgba[p * 4 + 1] >> 2) << 5 | rgba[p * 4 + 2] >> 3, p * 2);
  return out;
}

// Independently parse saved static HTML instead of accepting worker IDs. This
// is a bounded source check, not a browser/CSS layout or runtime DOM proof.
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
  assert.equal(ids.get('panel-minigame')?.parent.attributes.id, 'panels');
  assert.ok(Object.hasOwn(ids.get('panel-minigame').attributes, 'hidden'));
  return [...ids.keys()].sort();
}
function canvasInventory(before, after, inventory, root) {
  assert.deepEqual(before, after, 'Canvas runtime changed during diagnostic'); exactKeys(before, ['node', 'version', 'files']);
  assert.ok(typeof before.node === 'string' && /^v\d+\.\d+\.\d+$/.test(before.node)); assert.equal(before.version, '1.0.9');
  const base = resolve(root, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs'), files = {};
  for (const [path, pin] of inventory) if (inside(base, path) && /\.(js|json|node|dat)$/.test(path)) files[relative(base, path).split(sep).join('/')] = pin.sha256;
  assert.ok(Object.keys(files).length > 0 && Object.keys(files).some(p => p.endsWith('.node')));
  assert.ok(Object.hasOwn(files, 'canvas/package.json'), 'Admitted canvas package metadata required');
  assert.deepEqual(before.files, files, 'Full original canvas admission inventory, not current installation'); return Object.keys(files).length;
}
function modulesOf(w, inventory, budget, earned = false) {
  assert.ok(Array.isArray(w.modules) && w.modules.length > 0 && w.modules.length <= 1024);
  const apps = w.modules.filter(m => m.observer_appended === true); assert.equal(apps.length, 1);
  const root = normalProjectRootOf(apps[0].path), sourceRoot = resolve(root, 'src');
  const entry = resolve(apps[0].path), entryRelative = normalSourceRelative(entry, sourceRoot);
  assert.ok(isNormalObserverEntryPath(entryRelative), 'Observer-bearing entry must be app.js or packs/rop1/index.js');
  const legacyEntry = entryRelative !== 'packs/rop1/index.js';
  const modules = new Map();
  for (const m of w.modules) { checkpoint(budget); assert.ok(inside(sourceRoot, resolve(m.path)) && /\.js$/.test(m.path));
    assert.equal(m.identifier, pathToFileURL(resolve(m.path)).href); assert.ok(!modules.has(m.identifier)); sourceBytes(m, inventory, NORMAL_SOURCE_MODULE_LIMIT_BYTES);
    const app = resolve(m.path) === entry; assert.equal(m.observer_appended, app);
    assert.ok(!m.source.includes('__ropAuditReadOnlyOwnerReferences'), 'Read-only observer namespace collision');
    const suffix = legacyEntry ? (earned ? NORMAL_EARNED_APP_OBSERVER : NORMAL_APP_OBSERVER)
      : (earned ? NORMAL_EARNED_PACK_OBSERVER : NORMAL_PACK_OBSERVER);
    const sites = clockSites(m.source);
    if (earned && resolve(m.path) === resolve(root, 'src/packs/rop1/presentation/minigames/controller.js')) sites.push(...deriveNormalMiniClockSites(m.source));
    assert.equal(m.compiled_sha256, digest(m.source + (app ? suffix : ''))); assert.deepEqual(m.sites, sites); modules.set(m.identifier, m);
  }
  const app = apps[0];
  const packRows = [...modules.values()].map(m => ({ path: normalSourceRelative(m.path, sourceRoot), bytes: m.bytes, sha256: m.sha256 }))
    .filter(row => isNormalPackSourcePath(row.path));
  if (legacyEntry) {
    validateNormalObserver(app.source, earned); validateNormalAppClosure(app.source, w.app_closure); assert.equal(w.app_closure_use, CLOSURE_USE);
  } else {
    assert.equal(w.app_closure_use, NORMAL_PACK_CLOSURE_USE); validateNormalPackSourceClosure(w.app_closure, packRows);
  }
  const edges = new Map();
  for (const m of modules.values()) { checkpoint(budget); const imports = [], ast = parse(m.source, { ecmaVersion: 'latest', sourceType: 'module' });
    for (const statement of ast.body) if (statement.type === 'ImportDeclaration' || statement.type === 'ExportAllDeclaration' || statement.type === 'ExportNamedDeclaration' && statement.source) {
      const specifier = statement.source.value; assert.ok(typeof specifier === 'string' && /^\.\.?\//.test(specifier));
      const path = resolve(dirname(m.path), specifier); assert.ok(inside(resolve(root, 'src'), path) && /\.js$/.test(path));
      const id = pathToFileURL(path).href; assert.ok(modules.has(id), 'Missing complete static module graph'); imports.push(id);
    } edges.set(m.identifier, imports);
  }
  const reachable = new Set(), visit = id => { if (reachable.has(id)) return; reachable.add(id); for (const target of edges.get(id)) visit(target); };
  visit(app.identifier); assert.equal(reachable.size, modules.size, 'Runtime-only/unreachable module unsupported by boot profile');
  return { root, modules };
}

/** Source-only admission shared by the separately fixed earned diagnostic.
 * This exports no runtime, observer references, configurable profile or game
 * verdict. Legacy boot verification still uses its exact old suffix/sites. */
export function verifySavedNormalEarnedSource(w, result, budget, { source, manifestPins }) {
  sourceSeal(source); assert.deepEqual(result.source_before, source); assert.deepEqual(result.source_after, source);
  assert.equal(result.source_sealed, true); const inventory = inventoryOf(manifestPins);
  const { root, modules } = modulesOf(w, inventory, budget, true);
  const runtimeFiles = canvasInventory(result.canvas_runtime_before, result.canvas_runtime_after, inventory, root);
  const html = { path: resolve(root, 'public/index.html'), bytes: Buffer.byteLength(w.dom.html_source ?? ''),
    sha256: w.dom.html_sha256, source: w.dom.html_source };
  sourceBytes(html, inventory, 1024 * 1024); assert.deepEqual(w.dom.ids, staticHtml(html.source));
  assert.deepEqual(w.dom.limits, ['Static CPU DOM, not browser HTML/CSS/GPU/OS proof']); assets(w, root, inventory);
  return { root, modules, runtimeFiles, inventory };
}
function clocks(w, modules, budget) {
  let clock = START, advances = 0, reads = 0, context = null; const compiled = new Set(), scripts = new Map();
  assert.ok(Array.isArray(w.clock_ledger) && w.clock_ledger.length > 0 && w.clock_ledger.length <= 200000);
  for (const [index, row] of w.clock_ledger.entries()) { checkpoint(budget); assert.equal(row.index, index);
    if (row.kind === 'clock-advance') { assert.equal(row.previous, clock); assert.equal(row.value, clock + STEP); clock = row.value; advances++; }
    assert.equal(row.clock_ms, clock);
    if (row.kind === 'module-compiled') { const m = modules.get(row.identifier); assert.ok(m && !compiled.has(row.identifier)); compiled.add(row.identifier);
      for (const field of ['path', 'identifier', 'bytes', 'sha256', 'compiled_sha256', 'observer_appended', 'sites']) assert.deepEqual(row[field], m[field]); assert.equal(row.original_prefix_exact, true);
    } else if (row.kind === 'clock-read') { const m = modules.get(row.identifier); assert.ok(m && compiled.has(row.identifier)); reads++;
      assert.ok(['Date', 'performance'].includes(row.clock_kind)); assert.equal(row.value, clock); assert.equal(row.source_sha256, m.sha256); assert.equal(row.compiled_sha256, m.compiled_sha256);
      assert.ok(m.sites.some(site => site.kind === row.clock_kind && site.async === false && JSON.stringify(site) === JSON.stringify(row.site)), 'Admitted synchronous clock AST site');
      assert.match(row.script_id, /^\d+$/); integer(row.execution_context_id, 1); context ??= row.execution_context_id; assert.equal(row.execution_context_id, context);
      if (!scripts.has(row.identifier)) scripts.set(row.identifier, row.script_id); assert.equal(scripts.get(row.identifier), row.script_id);
      for (const [id, script] of scripts) if (id !== row.identifier) assert.notEqual(script, row.script_id);
    } else if (row.kind === 'wall-timer-registered') assert.ok(Number.isFinite(row.milliseconds) && row.milliseconds >= 0);
    else assert.equal(row.kind, 'clock-advance', 'Unknown or denied clock event');
  }
  assert.equal(compiled.size, modules.size); integer(advances, 0, LIMITS.max_pulses); assert.ok(reads > 0);
  assert.equal(w.clock.modules, modules.size); assert.equal(w.clock.reads, reads); assert.equal(w.clock.denied, 0); integer(w.clock.timers);
  assert.equal(w.clock.clock_ms, clock); assert.equal(w.clock.logical_ms, STEP * advances); assert.equal(w.clock.closed, false);
  assert.equal(w.clock.security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX'); assert.equal(w.clock.async_clock_ownership, 'LEXICAL_ASYNC_SITES_DENIED_HELPER_AFTER_AWAIT_NOT_PROVEN');
  assert.equal(w.clock.physical_clock_parity, 'NOT_PROVEN'); return { clock, advances, reads };
}
function lifecycle(w, clock, advances) {
  assert.ok(Array.isArray(w.lifecycle) && w.lifecycle.length > 0 && w.lifecycle.length <= 200000);
  const pending = new Map(), allocated = new Set(); let realmIndex = 0, current = START, active = null, scheduled = 0, closed = false;
  const realmKinds = ['module-compiled', 'clock-read', 'clock-advance', 'wall-timer-registered'];
  const otherKinds = ['platform-dom', 'excluded-audio-device', 'excluded-vibration-device', 'isolated-storage-read',
    'isolated-storage-write', 'isolated-storage-remove', 'console-warning'];
  for (const event of w.lifecycle) {
    assert.equal(closed, false, 'No lifecycle activity after realm closed'); integer(event.clock_ms, START, clock); assert.equal((event.clock_ms - START) % STEP, 0);
    assert.ok(['setup', 'actual-module-boot', 'boot-title-gate'].includes(event.stage), 'No gameplay/input lifecycle stage');
    if (realmKinds.includes(event.kind)) { const row = w.clock_ledger[realmIndex++]; assert.ok(row);
      for (const key of Object.keys(row)) assert.deepEqual(event[key], row[key], 'Exact complete realm ledger mirror');
      if (event.kind === 'clock-advance') { assert.equal(active, null); assert.equal(event.previous, current); current = event.value;
        active = { started: [...pending.keys()], ran: [], cancelled: [] }; }
    }
    assert.equal(event.clock_ms, current, 'Lifecycle current monotone pulse');
    if (event.kind === 'raf-request') { integer(event.id, 1); assert.equal(event.role, 'app'); assert.ok(!allocated.has(event.id), 'No RAF identifier reuse'); allocated.add(event.id); pending.set(event.id, event.role); }
    else if (event.kind === 'raf-cancel') { integer(event.id, 1); assert.equal(event.role, pending.get(event.id) ?? null);
      if (active?.started.includes(event.id) && !active.ran.some(r => r.id === event.id)) active.cancelled.push(event.id); pending.delete(event.id); }
    else if (event.kind === 'raf-callback') { assert.ok(active && active.started.includes(event.id)); assert.equal(pending.get(event.id), event.role);
      assert.ok(!active.ran.some(r => r.id === event.id)); pending.delete(event.id); active.ran.push({ id: event.id, role: event.role }); }
    else if (event.kind === 'scheduled-product-raf') { scheduled++; const executed = event.executed; assert.ok(active); assert.equal(event.clock_ms, START + STEP * scheduled);
      assert.equal(executed.clock_ms, current); assert.deepEqual(executed.started, active.started); assert.equal(executed.started.length, 1);
      assert.deepEqual(executed.ran, active.ran); assert.deepEqual(executed.ran, [{ id: executed.started[0], role: 'app' }]);
      assert.deepEqual(executed.cancelled, active.cancelled); assert.deepEqual(executed.cancelled, []);
      assert.deepEqual(executed.pending, [...pending].map(([id, role]) => ({ id, role }))); assert.equal(executed.pending.length, 1); active = null;
    } else if (event.kind === 'realm-closed') { assert.equal(event.stage, 'boot-title-gate'); assert.equal(event.index, w.clock_ledger.length); closed = true; }
    else if (event.kind === 'platform-dom') {
      assert.ok(typeof event.phase === 'string'); assert.ok(!/keyboard|pointer|default-activation|click/.test(event.phase), 'No delivered input in boot diagnostic');
      if (['listener-before', 'listener-after'].includes(event.phase)) assert.ok(!/^(?:key|pointer|mouse|touch|click|dblclick|wheel)/.test(event.type ?? ''), 'No input listener delivery');
    } else assert.ok(realmKinds.includes(event.kind) || otherKinds.includes(event.kind), 'Unregistered/game/input lifecycle kind');
  }
  assert.equal(realmIndex, w.clock_ledger.length); assert.equal(active, null); assert.equal(current, clock); assert.equal(scheduled, advances); assert.equal(closed, true);
  // Queue.clear is a host operation, not a product callback. Its positive step
  // is checked below; the product lane itself must retain one actual app RAF.
  assert.equal(pending.size, 1); assert.equal([...pending.values()][0], 'app');
}
function assets(w, root, inventory) {
  assert.ok(Array.isArray(w.assets) && w.assets.length >= 6 && w.assets.length <= 8192);
  assert.ok(Array.isArray(w.asset_json_sources) && w.asset_json_sources.length === 6); const json = new Map();
  for (const row of w.asset_json_sources) { const path = resolve(row.path); assert.ok(!json.has(path));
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
  assert.deepEqual([...requestedJson].sort(), [...json.keys()].sort(), 'All six actual boot JSON fetches retained');
}
function cleanup(w, clock) {
  assert.ok(w.cleanup); assert.equal(w.cleanup.error, null); assert.deepEqual(w.cleanup.errors, []); assert.ok(!w.cleanup_error);
  for (const field of ['pending_raf', 'pending_paint', 'pending_decode', 'wall_timers']) assert.equal(w.cleanup[field], 0);
  assert.equal(w.cleanup.realm_closed, true); assert.equal(w.cleanup.restored_forwarding_observers, 4);
  assert.ok(Array.isArray(w.cleanup.steps)); assert.deepEqual(w.cleanup.steps.map(row => row.phase), CLEANUP);
  for (const row of w.cleanup.steps) { exactKeys(row, ['phase', 'ok', 'clock_ms']); assert.equal(row.ok, true); assert.equal(row.clock_ms, clock); }
}
function pictures(w, clock, advances, directory, budget) {
  assert.ok(Array.isArray(w.rows) && w.rows.length === advances + 2 && w.rows.length <= 98); const images = new Map();
  assert.ok(Array.isArray(w.receipts) && w.receipts.length <= 128);
  verifyRenderObservationOrder(w.receipts, w.rows);
  for (const [i, r] of w.receipts.entries()) { assert.equal(r.index, i); assert.equal(r.kind, 'renderer-request'); assert.equal(r.screen, 'title');
    integer(r.request, 1); assert.equal(r.session_id, null); assert.equal(r.map_id, null); assert.equal(r.post_session_id, null); assert.equal(r.post_map_id, null);
    assert.ok(['painted', 'stale'].includes(r.status)); assert.equal(typeof r.causal_current, 'boolean'); integer(r.clock_ms, START, clock); integer(r.completed_clock_ms, r.clock_ms, clock);
    assert.equal(typeof r.raw_result === 'string' ? r.raw_result : r.raw_result.status, r.status);
    if (r.causal_current) assert.equal(r.post_request, r.request);
  }
  for (const [i, row] of w.rows.entries()) { checkpoint(budget); assert.equal(row.index, i);
    const final = i === w.rows.length - 1, pulse = final ? advances : i;
    assert.equal(row.pulse, pulse); assert.equal(row.clock_ms, START + STEP * pulse);
    assert.equal(row.label, i === 0 ? 'boot-surface' : final ? 'boot-title-gate' : 'startup-title-gate-' + (i - 1));
    assert.equal(row.stage, final ? 'boot-title-gate' : 'actual-module-boot'); assert.ok(['splash', 'title'].includes(row.screen));
    assert.equal(row.session_id, null); assert.ok(row.snapshot == null); assert.equal(row.canvas_hidden, false); integer(row.request, 1);
    assert.equal(row.menu_open, false); assert.equal(row.secondary, null); assert.equal(row.pending_actions, 0); assert.equal(row.paint_busy, false); assert.equal(row.title_paint_busy, false);
    assert.equal(row.latest_renderer_receipt, null); assert.equal(row.pixel_credit, 'SURFACE_OBSERVATION_ONLY'); assert.equal(typeof row.title_gate_open, 'boolean');
    integer(row.gameFrame); integer(row.titleFrame); integer(row.reveal); integer(row.page);
    if (row.screen === 'splash') { assert.ok(row.splash); integer(row.splash.counter); assert.equal(typeof row.splash.presented, 'boolean'); assert.equal(typeof row.splash.title_ready, 'boolean'); assert.equal(row.title_gate_open, false); }
    else { assert.equal(row.splash, null); assert.equal(row.title?.view, 'title', 'No main/new/confirmation title state'); }
    if (i === 0) { assert.equal(row.screen, 'splash', 'Actual startup splash is not skipped'); assert.equal(row.splash.counter, 0); assert.equal(row.splash.presented, true); }
    if (i && w.rows[i - 1].screen === 'title') assert.equal(row.screen, 'title', 'Splash retirement is terminal');
    if (i && row.screen === 'splash') { const previous = w.rows[i - 1].splash.counter;
      integer(row.splash.counter, previous, previous + 1); assert.equal(row.splash.presented, true); }
    if (i < w.rows.length - 2) assert.equal(row.screen === 'title' && row.title_gate_open, false, 'No extra pulses after first open title gate');
    const file = saved(budget, directory, row.image, 8 * 1024 * 1024), decoded = png(budget, file.bytes); assert.deepEqual([decoded.width, decoded.height], [240, 400]);
    assert.equal(digest(decoded.rgba), row.rgba_sha256); assert.equal(digest(words(decoded.rgba)), row.rgb565_sha256);
    const path = resolve(row.image.path); if (images.has(path)) assert.deepEqual(row.image, images.get(path)); else images.set(path, row.image);
    const observed = w.receipts.findLast(r => r.status === 'painted' && r.causal_current && r.request === row.request && r.session_id === null && r.screen === row.screen && r.completed_clock_ms <= row.clock_ms && completedBeforeObservation(r, row));
    assert.equal(row.observed_renderer_receipt, observed?.index ?? null, 'Exact latest completed weak paint correlation, never parity credit');
  }
  assert.deepEqual(w.png_files, [...images.values()], 'Complete deduplicated boot PNG inventory');
  const last = w.rows.at(-1), before = w.rows.at(-2); assert.equal(last.clock_ms, clock); assert.equal(last.screen, 'title'); assert.equal(last.title_gate_open, true);
  assert.equal(before.screen, 'title'); assert.equal(before.title_gate_open, true);
  // Final capture has no intervening input/RAF: all owner/image state matches.
  const project = row => Object.fromEntries(Object.entries(row).filter(([key]) => !['index', 'label', 'stage', 'observation_order'].includes(key)));
  assert.deepEqual(project(last), project(before)); return { rows: w.rows.length, pngs: images.size, final: last };
}

/** Validate saved finite diagnostic only; never promote it to parity acceptance. */
export function verifyNormalBootEvidence(result, directory, budget = createEvidenceBudget(), { source, manifestPins } = {}) {
  if (result.audit_kind !== 'actual-module-web-boot-gate-diagnostic') return { applicable: false, diagnostic_observed: false, game_pixel_credit: 0 };
  checkpoint(budget); assert.equal(result.schema_version, 1); assert.equal(result.pack, 1); sourceSeal(source);
  assert.deepEqual(result.source_before, source); assert.deepEqual(result.source_after, source); assert.equal(result.source_sealed, true);
  assert.equal(result.status, 'NORMAL_BOOT_DIAGNOSTIC_RECORDED'); assert.equal(result.diagnostic_observed, true); assert.deepEqual(result.failures, []);
  assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.equal(result.game_pixel_credit, 0); assert.equal(result.accepted_scoped_result, false);
  for (const key of ['native_artifact', 'native_terminal', 'screenshots', 'original_guest_artifact']) assert.ok(!Object.hasOwn(result, key), 'No native/paired artifact in web boot diagnostic');
  const inventory = inventoryOf(manifestPins), file = saved(budget, directory, result.web_artifact, 128 * 1024 * 1024);
  const text = file.bytes.toString('utf8'); assert.ok(Buffer.from(text).equals(file.bytes), 'Saved web artifact exact UTF8'); const w = JSON.parse(text);
  assert.equal(w.audit_kind, 'actual-product-module-web-boot-gate'); assert.equal(w.status, 'WEB_BOOT_GATE_OBSERVED'); assert.equal(w.full_pack_parity, 'NOT_PROVEN');
  assert.deepEqual(w.limits, LIMITS); assert.deepEqual(w.errors, []); assert.ok(!w.error && !w.failure); assert.deepEqual(w.inputs, []); assert.deepEqual(w.instructions, []);
  const { root, modules } = modulesOf(w, inventory, budget), runtimeFiles = canvasInventory(result.canvas_runtime_before, result.canvas_runtime_after, inventory, root);
  const html = { path: resolve(root, 'public/index.html'), bytes: Buffer.byteLength(w.dom.html_source ?? ''), sha256: w.dom.html_sha256, source: w.dom.html_source };
  sourceBytes(html, inventory, 1024 * 1024); assert.deepEqual(w.dom.ids, staticHtml(html.source));
  assert.deepEqual(w.dom.limits, ['Static CPU DOM, not browser HTML/CSS/GPU/OS proof']); assets(w, root, inventory);
  const { clock, advances, reads } = clocks(w, modules, budget); lifecycle(w, clock, advances); cleanup(w, clock);
  const p = pictures(w, clock, advances, directory, budget);
  assert.deepEqual(w.summary, { pulses: advances, input_pairs: 0, frames: p.rows, session_generations: 0, title_gate: p.final,
    source_normalization: 'NONE', boot: 'ACTUAL_MODULE_ENTRY', source_body_rewriting: 'NONE_READ_ONLY_OBSERVER_APPENDED', physical_parity: 'NOT_PROVEN' });
  assert.deepEqual(result.summary, { original_executions: 0, semantic_pairs: 0, web_rows: p.rows, web_pngs: p.pngs, web_modules: modules.size,
    pulses: advances, input_pairs: 0, session_generations: 0, title_gate: p.final, physical_parity: 'NOT_PROVEN' }); checkpoint(budget);
  return { applicable: true, status: 'SAVED_WEB_BOOT_DIAGNOSTIC_VERIFIED', diagnostic_observed: true, accepted_scoped_result: false,
    game_pixel_credit: 0, original_executions: 0, semantic_pairs: 0, input_pairs: 0, session_generations: 0,
    web_png_rows_verified: p.rows, web_unique_pngs_verified: p.pngs, source_modules_verified: modules.size,
    recorded_clock_reads_verified: reads, web_pulses: advances, canvas_admitted_files_verified: runtimeFiles,
    web_surfaces: w.rows.map(row => ({ index: row.index, label: row.label, stage: row.stage, pulse: row.pulse, clock_ms: row.clock_ms,
      screen: row.screen, path: row.image.path, width: 240, height: 400, image: row.image,
      rgba_sha256: row.rgba_sha256, rgb565_sha256: row.rgb565_sha256, pixel_credit: 'SURFACE_OBSERVATION_ONLY' })),
    declared_saved_web_rows_verified: true, all_game_frames_independently_verified: false,
    clock_site_context_binding: 'SAVED_INSPECTOR_SCRIPT_CONTEXT_HASH_RECEIPTS_VERIFIED_NOT_LIVE_REEXECUTED',
    title_gate_semantics: 'RECORDED_PRODUCT_BOOLEAN_NOT_INDEPENDENTLY_TIMING_REDERIVED',
    source_admission: 'SAVED_EXACT_SOURCE_BYTES_MATCH_ORIGINAL_MANIFEST_NOT_CURRENT_INSTALLATION',
    security_sandbox: 'NOT_PROVEN_NOT_SECURITY_SANDBOX', physical_display: 'NOT_PROVEN', cursor_contamination: 'NOT_ASSESSED',
    full_pack_parity: 'NOT_PROVEN', original_pixel_parity: 'NOT_PROVEN', first_room_parity: 'NOT_PROVEN',
    pins: [file.pin, ...w.png_files] };
}
