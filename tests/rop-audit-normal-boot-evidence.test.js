// Complete synthetic stored receipts/PNG bytes. No app, VM, Canvas, original
// CPU, browser or physical input is run. A fixture pass is tool qualification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { verifyNormalBootEvidence } from '../tools/rop-audit/rop1-normal-boot-evidence.mjs';
import { digest, createEvidenceBudget } from '../tools/rop-audit/rop1-parity-evidence.mjs';
import { NORMAL_APP_OBSERVER, NORMAL_PACK_OBSERVER, NORMAL_PACK_CLOSURE_USE, clockSites,
  extractNormalPackSourceClosure, normalSourceRelative } from '../tools/rop-audit/rop1-normal-realm.mjs';
import { extractNormalAppClosure, freeNames, NORMAL_APP_ROOTS } from '../tools/rop-audit/rop1-normal-app-closure.mjs';

const START = 100000, STEP = 55, LIMITS = { start_ms: START, pulse_ms: STEP, max_pulses: 96, max_inputs: 0, max_rows: 128,
  title_budget: 96, opening_budget: 0, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 30000 };
const clone = value => structuredClone(value);
const publicHtml = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../public/index.html'), 'utf8');
function crc(bytes) { let c = 0xffffffff; for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
function pngBytes(rgba) {
  const chunk = (name, data) => { const type = Buffer.from(name), out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length); type.copy(out, 4); data.copy(out, 8);
    out.writeUInt32BE(crc(Buffer.concat([type, data])), 8 + data.length); return out; };
  const header = Buffer.alloc(13); header.writeUInt32BE(240); header.writeUInt32BE(400, 4); header[8] = 8; header[9] = 6;
  const raw = Buffer.alloc(400 * 961); for (let y = 0; y < 400; y++) rgba.copy(raw, y * 961 + 1, y * 960, (y + 1) * 960);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function rawWords(rgba) { const out = Buffer.alloc(192000); for (let p = 0; p < 96000; p++) out.writeUInt16LE((rgba[p * 4] >> 3) << 11 | (rgba[p * 4 + 1] >> 2) << 5 | rgba[p * 4 + 2] >> 3, p * 2); return out; }

// Exported for another synthetic test's fixture composition, never for audits.
export function buildSyntheticBootFixture(t) { return buildSyntheticWebBootFixture(t, false); }
// Modular Pack-1 entrypoint branch: packs/rop1/index.js plus its pack lanes.
export function buildSyntheticPackBootFixture(t) { return buildSyntheticWebBootFixture(t, true); }
function buildSyntheticWebBootFixture(t, modularPack) {
  const directory = mkdtempSync(resolve(tmpdir(), 'rop-web-boot-evidence-test-'));
  t.after(() => { assert.ok(directory.startsWith(resolve(tmpdir(), 'rop-web-boot-evidence-test-'))); rmSync(directory, { recursive: true, force: true }); });
  const root = resolve(directory, 'synthetic-project'), inventory = [];
  const pin = (path, bytes) => { const row = { path, bytes: bytes.length, sha256: digest(bytes) }; inventory.push(row); return row; };
  const save = (name, bytes) => { const path = resolve(directory, name); writeFileSync(path, bytes); return { path, bytes: bytes.length, sha256: digest(bytes) }; };
  const source = { fingerprint: digest('synthetic fp'), version: 1, pack: 1, head: 'a'.repeat(40), tracked_diff_sha256: digest('tracked'),
    untracked_sha256: digest('untracked'), untracked_files: [], ignored_inputs_sha256: digest('ignored'), ignored_input_files: 0 };
  const sourceRoot = resolve(root, 'src'), observerSuffix = modularPack ? NORMAL_PACK_OBSERVER : NORMAL_APP_OBSERVER;
  const moduleRecord = (path, text, app) => ({ ...pin(path, Buffer.from(text)), identifier: pathToFileURL(path).href, source: text,
    compiled_sha256: digest(text + (app ? observerSuffix : '')), observer_appended: app, sites: clockSites(text) });
  let app, modules, appClosure, appClosureUse;
  if (modularPack) {
    const entrySource = 'import { isRoomIdle } from "./core/player-actions.js";\n'
      + 'import { hostLabel } from "./host/state.js";\n'
      + 'export function bootPack1() { return Date.now() + (isRoomIdle() ? hostLabel : 0); }\n';
    app = moduleRecord(resolve(sourceRoot, 'packs/rop1/index.js'), entrySource, true);
    const packLane = moduleRecord(resolve(sourceRoot, 'packs/rop1/host/state.js'), 'export const hostLabel = 1;\n', false);
    const playerActions = moduleRecord(resolve(sourceRoot, 'packs/rop1/core/player-actions.js'), 'export function isRoomIdle() { return true; }\n', false);
    modules = [app, packLane, playerActions];
    const packRows = modules.map(row => ({ path: normalSourceRelative(row.path, sourceRoot), bytes: row.bytes, sha256: row.sha256 }))
      .filter(row => row.path === 'packs/rop1/index.js' || row.path === 'packs/rop1/descriptor.js' || row.path.startsWith('packs/rop1/host/'));
    appClosure = extractNormalPackSourceClosure(packRows);
    appClosureUse = NORMAL_PACK_CLOSURE_USE;
  } else {
    const existing = new Set([...NORMAL_APP_ROOTS, 'canvas', 'renderer']);
    const moduleSource = 'import { dependency } from "./dep.js";\nexport function tick() { return Date.now() + dependency; }\n'
      + NORMAL_APP_ROOTS.map(name => `function ${name}() {}`).join('\n')
      + '\nconst canvas = document.getElementById("game"); const renderer = {}; const GAME_SELECTION = {selector:false};\n'
      + 'let ' + freeNames(NORMAL_APP_OBSERVER).filter(name => !existing.has(name)).join(',') + ';\n'
      + 'function installBackGestureClr() {} function installMarginTouchClamp() {} function installGhostClickFilter() {} function installFocusModality() {}\n'
      + 'document.addEventListener("keydown", function key(){}); document.addEventListener("keyup", function release(){}); canvas.addEventListener("pointerdown", function pointer(){});\n'
      + 'installBackGestureClr(); installMarginTouchClamp(); installGhostClickFilter(); try { installFocusModality(); } catch(error) {}\n'
      + 'renderer.setEffectsHost({}); if (GAME_SELECTION.selector) { boot(); } else { startRoP2(); }\n';
    app = moduleRecord(resolve(sourceRoot, 'app.js'), moduleSource, true);
    const dep = moduleRecord(resolve(sourceRoot, 'dep.js'), 'export const dependency = 0;\n', false);
    modules = [app, dep];
    appClosure = extractNormalAppClosure(moduleSource);
    appClosureUse = 'SOURCE_METADATA_ONLY_FULL_ORIGINAL_APP_MODULE_EXECUTED_WITH_READ_ONLY_OBSERVER_SUFFIX';
  }
  const html = pin(resolve(root, 'public/index.html'), Buffer.from(publicHtml));
  const assetJson = ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text'].map(name => {
    const text = name === 'manifest' ? JSON.stringify({ images: [{ src: '/assets/images/synthetic.png', id: digest('synthetic image') }] }) : '{}';
    return { ...pin(resolve(root, 'public/assets', name + '.json'), Buffer.from(text)), source: text };
  });
  const runtimeBase = resolve(root, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs'), runtimeFiles = {};
  for (const name of ['canvas/package.json', 'canvas/index.js', 'canvas-win32-x64-msvc/canvas.node']) {
    const bytes = Buffer.from(name === 'canvas/package.json' ? '{"version":"1.0.9"}' : name); runtimeFiles[name] = pin(resolve(runtimeBase, name), bytes).sha256;
  }
  const runtime = { node: 'v24.13.0', version: '1.0.9', files: runtimeFiles };
  const rgbaSplash = Buffer.alloc(384000, 255), rgbaTitle = Buffer.alloc(384000); for (let p = 3; p < rgbaTitle.length; p += 4) rgbaTitle[p] = 255;
  const splashPng = save('splash.png', pngBytes(rgbaSplash)), titlePng = save('title.png', pngBytes(rgbaTitle));
  const w = { audit_kind: 'actual-product-module-web-boot-gate', status: 'WEB_BOOT_GATE_OBSERVED', full_pack_parity: 'NOT_PROVEN', limits: LIMITS,
    rows: [], inputs: [], instructions: [], receipts: [], errors: [], modules,
    app_closure: appClosure, app_closure_use: appClosureUse,
    dom: { html_sha256: html.sha256, html_source: publicHtml, ids: [...publicHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]).sort(), limits: ['Static CPU DOM, not browser HTML/CSS/GPU/OS proof'] },
    assets: assetJson.map((row, i) => ({ path: row.path, bytes: row.bytes, sha256: row.sha256, url: 'assets/' + ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text'][i] + '.json' })),
    asset_json_sources: assetJson, lifecycle: [], clock_ledger: [], png_files: [splashPng, titlePng],
    cleanup: { error: null, errors: [], pending_raf: 0, pending_paint: 0, pending_decode: 0, wall_timers: 0, realm_closed: true, restored_forwarding_observers: 4,
      steps: ['retain-realm-ledger', ...Array.from({ length: 4 }, (_, i) => 'restore-forwarding-' + i), 'unmount-title', 'unmount-secondary', 'clear-raf', 'close-realm', 'restore-raster-environment']
        .map(phase => ({ phase, ok: true, clock_ms: START + 2 * STEP })) } };
  const life = (kind, ms, fields = {}, stage = 'actual-module-boot') => w.lifecycle.push({ index: w.lifecycle.length, kind, stage, clock_ms: ms, ...fields });
  const clockRow = (kind, ms, fields = {}) => { const row = { index: w.clock_ledger.length, kind, clock_ms: ms, ...fields }; w.clock_ledger.push(row); life(kind, ms, row); };
  for (const m of w.modules) { const { source: _source, ...fields } = m; clockRow('module-compiled', START, { ...fields, original_prefix_exact: true }); }
  const read = ms => clockRow('clock-read', ms, { clock_kind: 'Date', value: ms, identifier: app.identifier, source_sha256: app.sha256,
    compiled_sha256: app.compiled_sha256, site: app.sites[0], script_id: '101', execution_context_id: 7 }); read(START);
  life('raf-request', START, { id: 1, role: 'app' });
  for (let pulse = 1; pulse <= 2; pulse++) { const ms = START + STEP * pulse; clockRow('clock-advance', ms, { previous: ms - STEP, value: ms });
    life('raf-callback', ms, { id: pulse, role: 'app' }); life('raf-request', ms, { id: pulse + 1, role: 'app' }); read(ms);
    life('scheduled-product-raf', ms, { executed: { clock_ms: ms, started: [pulse], ran: [{ id: pulse, role: 'app' }], cancelled: [], pending: [{ id: pulse + 1, role: 'app' }] } });
  }
  life('realm-closed', START + 2 * STEP, { index: w.clock_ledger.length }, 'boot-title-gate');
  w.clock = { reads: 3, denied: 0, modules: modules.length, timers: 0, logical_ms: STEP * 2, clock_ms: START + STEP * 2, closed: false,
    security_sandbox: 'NOT_PROVEN_NOT_SECURITY_SANDBOX', async_clock_ownership: 'LEXICAL_ASYNC_SITES_DENIED_HELPER_AFTER_AWAIT_NOT_PROVEN', physical_clock_parity: 'NOT_PROVEN' };
  for (let i = 0; i < 4; i++) { const splash = i === 0, final = i === 3, pulse = final ? 2 : i, rgba = splash ? rgbaSplash : rgbaTitle;
    w.rows.push({ index: i, observation_order: i, label: splash ? 'boot-surface' : final ? 'boot-title-gate' : 'startup-title-gate-' + (i - 1), stage: final ? 'boot-title-gate' : 'actual-module-boot',
      pulse, clock_ms: START + STEP * pulse, screen: splash ? 'splash' : 'title', request: 1, session_id: null,
      title: splash ? undefined : { view: 'title' }, title_gate_open: i >= 2, splash: splash ? { counter: 0, presented: true, title_ready: true } : null,
      gameFrame: 0, titleFrame: splash ? 0 : 1, reveal: 0, page: 0, paint_busy: false, title_paint_busy: false, menu_open: false, secondary: null, pending_actions: 0, canvas_hidden: false,
      rgba_sha256: digest(rgba), rgb565_sha256: digest(rawWords(rgba)), image: splash ? splashPng : titlePng,
      observed_renderer_receipt: null, latest_renderer_receipt: null, pixel_credit: 'SURFACE_OBSERVATION_ONLY' });
  }
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-module-web-boot-gate-diagnostic', status: 'NORMAL_BOOT_DIAGNOSTIC_RECORDED',
    full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0, accepted_scoped_result: false, diagnostic_observed: true,
    source_before: source, source_after: source, source_sealed: true, failures: [], canvas_runtime_before: runtime, canvas_runtime_after: clone(runtime) };
  const refresh = () => { w.summary = { pulses: 2, input_pairs: 0, frames: w.rows.length, session_generations: 0, title_gate: clone(w.rows.at(-1)),
    source_normalization: 'NONE', boot: 'ACTUAL_MODULE_ENTRY', source_body_rewriting: 'NONE_READ_ONLY_OBSERVER_APPENDED', physical_parity: 'NOT_PROVEN' };
    result.summary = { original_executions: 0, semantic_pairs: 0, web_rows: w.rows.length, web_pngs: w.png_files.length, web_modules: w.modules.length,
      pulses: 2, input_pairs: 0, session_generations: 0, title_gate: clone(w.rows.at(-1)), physical_parity: 'NOT_PROVEN' };
    result.web_artifact = save('web.json', Buffer.from(JSON.stringify(w))); };
  refresh();
  const verify = () => verifyNormalBootEvidence(result, directory, createEvidenceBudget(), { source, manifestPins: inventory });
  return { directory, root, source, inventory, result, w, save, refresh, verify };
}

test('complete synthetic stored boot fixture verifies only diagnostic; game/native/physical credit remains zero', t => {
  const f = buildSyntheticBootFixture(t), out = f.verify(); assert.equal(out.applicable, true); assert.equal(out.diagnostic_observed, true);
  assert.equal(out.game_pixel_credit, 0); assert.equal(out.accepted_scoped_result, false); assert.equal(out.original_executions, 0); assert.equal(out.semantic_pairs, 0);
  assert.equal(out.web_png_rows_verified, 4); assert.equal(out.web_unique_pngs_verified, 2); assert.equal(out.recorded_clock_reads_verified, 3);
  assert.equal(out.source_modules_verified, 2); assert.equal(out.canvas_admitted_files_verified, 3);
  assert.equal(out.all_game_frames_independently_verified, false); assert.equal(out.full_pack_parity, 'NOT_PROVEN'); assert.equal(out.physical_display, 'NOT_PROVEN');
  assert.equal(out.cursor_contamination, 'NOT_ASSESSED'); assert.equal(out.web_surfaces.length, 4); assert.equal(out.pins.length, 3);
  assert.equal(out.title_gate_semantics, 'RECORDED_PRODUCT_BOOLEAN_NOT_INDEPENDENTLY_TIMING_REDERIVED');
  assert.ok(out.web_surfaces.every(row => row.path === row.image.path && row.width === 240 && row.height === 400));
});
test('complete synthetic modular Pack-1 boot fixture verifies the packs/rop1/index.js branch, never legacy app.js', t => {
  const f = buildSyntheticPackBootFixture(t), out = f.verify();
  assert.equal(out.applicable, true); assert.equal(out.diagnostic_observed, true); assert.equal(out.game_pixel_credit, 0);
  assert.equal(out.source_modules_verified, 3); assert.equal(out.web_png_rows_verified, 4); assert.equal(out.web_unique_pngs_verified, 2);
  assert.equal(out.recorded_clock_reads_verified, 3); assert.equal(out.full_pack_parity, 'NOT_PROVEN');
  assert.equal(f.w.app_closure_use, NORMAL_PACK_CLOSURE_USE);
  assert.deepEqual(f.w.app_closure.files.map(row => row.path), ['packs/rop1/host/state.js', 'packs/rop1/index.js']);
  assert.equal(f.w.modules.filter(module => module.observer_appended).length, 1);
  assert.equal(f.w.modules.find(module => module.observer_appended).path, resolve(f.root, 'src/packs/rop1/index.js'));
  assert.equal(f.w.modules.some(module => module.path.endsWith('app.js')), false);
});
test('other proof kind is nonapplicable without any file read', () => assert.deepEqual(verifyNormalBootEvidence({ audit_kind: 'other' }, 'missing'),
  { applicable: false, diagnostic_observed: false, game_pixel_credit: 0 }));

const rejects = [
  ['producer verdict cannot grant game pixel credit', f => { f.result.game_pixel_credit = 1; }],
  ['parity acceptance cannot be promoted', f => { f.result.accepted_scoped_result = true; }],
  ['diagnostic observed flag required', f => { f.result.diagnostic_observed = false; }],
  ['failed status cannot verify as observed', f => { f.result.status = 'INCOMPLETE'; }],
  ['source after drift rejected', f => { f.result.source_after = { ...f.source, fingerprint: digest('changed') }; }],
  ['unsealed source rejected', f => { f.result.source_sealed = false; }],
  ['native artifact forbidden even if unused', f => { f.result.native_artifact = {}; }],
  ['original credit summary cannot be smuggled', f => { f.result.summary.original_executions = 1; }],
  ['raw artifact pin corruption detected without trusting verdict', f => { f.result.web_artifact.sha256 = digest('changed'); }],
  ['input list forbidden', f => { f.w.inputs.push({ type: 'keydown' }); f.refresh(); }],
  ['instructions forbidden', f => { f.w.instructions.push({ opcode: 3 }); f.refresh(); }],
  ['session ownership forbidden', f => { f.w.rows[1].session_id = 1; f.refresh(); }],
  ['snapshot gameplay forbidden', f => { f.w.rows[1].snapshot = { mapId: 0 }; f.refresh(); }],
  ['latest renderer room credit forbidden', f => { f.w.rows[1].latest_renderer_receipt = 0; f.refresh(); }],
  ['intermediate pixel credit promotion forbidden', f => { f.w.rows[1].pixel_credit = 'CAUSAL_CURRENT_RENDERER_RECEIPT'; f.refresh(); }],
  ['final gate closed rejected', f => { f.w.rows.at(-1).title_gate_open = false; f.refresh(); }],
  ['initial splash cannot be skipped', f => { Object.assign(f.w.rows[0], { screen: 'title', splash: null, title: { view: 'title' } }); f.refresh(); }],
  ['intermediate missing pulse capture rejected', f => { f.w.rows.splice(1, 1); f.w.rows.forEach((r, i) => { r.index = i; }); f.refresh(); }],
  ['post gate extra capture/pulse cannot be hidden', f => { f.w.rows[1].title_gate_open = true; f.refresh(); }],
  ['all PNG file inventory required', f => { f.w.png_files.pop(); f.refresh(); }],
  ['RGBA saved pixels independently rehashed', f => { f.w.rows[1].rgba_sha256 = digest('wrong'); f.refresh(); }],
  ['RGB565 saved pixels independently rehashed', f => { f.w.rows[1].rgb565_sha256 = digest('wrong'); f.refresh(); }],
  ['PNG stale pin rejected', f => { f.w.rows[1].image.sha256 = digest('wrong'); f.refresh(); }],
  ['compiled source body rewriting rejected', f => { f.w.modules[0].compiled_sha256 = digest('replacement'); f.refresh(); }],
  ['module static graph omission rejected', f => { f.w.modules.pop(); f.refresh(); }],
  ['AST clock-site mutation rejected', f => { f.w.modules[0].sites[0].line++; f.refresh(); }],
  ['closure extraction mutation rejected', f => { f.w.app_closure.units[0].sha256 = digest('wrong'); f.refresh(); }],
  ['unknown clock caller context rejected', f => { f.w.clock_ledger.find(r => r.kind === 'clock-read').execution_context_id = 8; f.refresh(); }],
  ['clock value receipt must be logical', f => { f.w.clock_ledger.find(r => r.kind === 'clock-read').value++; f.refresh(); }],
  ['unmirrored clock receipt rejected', f => { f.w.lifecycle.splice(f.w.lifecycle.findIndex(r => r.kind === 'clock-read'), 1); f.refresh(); }],
  ['reused RAF generation rejected', f => { f.w.lifecycle.find(r => r.kind === 'raf-request' && r.id === 2).id = 1; f.refresh(); }],
  ['callback not from scheduled snapshot rejected', f => { f.w.lifecycle.find(r => r.kind === 'raf-callback').id = 999; f.refresh(); }],
  ['scheduled pending cannot forge callback lineage', f => { f.w.lifecycle.find(r => r.kind === 'scheduled-product-raf').executed.pending = []; f.refresh(); }],
  ['imported minigame RAF role rejected', f => { f.w.lifecycle.find(r => r.kind === 'raf-request').role = 'imported-mini'; f.refresh(); }],
  ['realm close proof required', f => { f.w.lifecycle.pop(); f.refresh(); }],
  ['game lifecycle event rejected', f => { f.w.lifecycle.splice(-1, 0, { kind: 'actual-map-entered', map: 0, stage: 'actual-module-boot', clock_ms: START + STEP * 2 }); f.refresh(); }],
  ['platform input listener delivery rejected', f => { f.w.lifecycle.splice(-1, 0, { kind: 'platform-dom', phase: 'listener-before', type: 'keydown', stage: 'actual-module-boot', clock_ms: START + STEP * 2 }); f.refresh(); }],
  ['cleanup pending task rejected', f => { f.w.cleanup.pending_paint = 1; f.refresh(); }],
  ['cleanup observer count rejected', f => { f.w.cleanup.restored_forwarding_observers = 3; f.refresh(); }],
  ['positive cleanup step required', f => { f.w.cleanup.steps[7].ok = false; f.refresh(); }],
  ['cleanup phase ordering required', f => { f.w.cleanup.steps.reverse(); f.refresh(); }],
  ['full historical runtime inventory required', f => { delete f.result.canvas_runtime_before.files['canvas/index.js']; delete f.result.canvas_runtime_after.files['canvas/index.js']; }],
  ['runtime after mismatch rejected', f => { f.result.canvas_runtime_after.version = '2.0.0'; }],
  ['original admission duplicate rejected', f => { f.inventory.push(clone(f.inventory[0])); }],
  ['HTML worker ID omission rejected', f => { f.w.dom.ids.pop(); f.refresh(); }],
  ['HTML source differing from admission rejected', f => { f.w.dom.html_source = publicHtml.replace('tabindex="0"', 'tabindex="1"'); f.refresh(); }],
  ['six boot JSON source bodies required', f => { f.w.asset_json_sources.pop(); f.refresh(); }],
  ['asset JSON source body hash rejected', f => { f.w.asset_json_sources[0].source += ' '; f.refresh(); }],
  ['unmanifested or other-pack resource forbidden', f => { f.w.assets.push({ ...f.w.assets[0], url: 'assets2/manifest.json' }); f.refresh(); }],
  ['actual boot JSON fetch omission rejected', f => { f.w.assets.pop(); f.refresh(); }],
  ['resource external origin rejected', f => { f.w.assets[0].url = 'https://example.invalid/assets/manifest.json'; f.refresh(); }],
  ['registered literal budget required', f => { f.w.limits = { ...f.w.limits, max_pulses: 1000 }; f.refresh(); }],
  ['boot capture total order required without backfilling legacy raw', f => { for (const row of f.w.rows) delete row.observation_order; f.refresh(); }],
  ['boot observation order cannot be a string', f => { f.w.rows[0].observation_order = '0'; f.refresh(); }],
  ['boot observation order cannot be a boolean', f => { f.w.rows[0].observation_order = false; f.refresh(); }],
  ['boot dense global observation order required', f => { f.w.rows.at(-1).observation_order++; f.refresh(); }],
];
for (const [name, mutate] of rejects) test(name, t => { const f = buildSyntheticBootFixture(t); mutate(f); assert.throws(f.verify); });

test('fresh evidence budget cap is enforced before reading web artifact', t => { const f = buildSyntheticBootFixture(t), budget = createEvidenceBudget(); budget.limits.raw_bytes = 1;
  assert.throws(() => verifyNormalBootEvidence(f.result, f.directory, budget, { source: f.source, manifestPins: f.inventory })); });
test('source-only saved verification never needs current installed runtime or product paths', t => {
  const f = buildSyntheticBootFixture(t); assert.equal(f.verify().status, 'SAVED_WEB_BOOT_DIAGNOSTIC_VERIFIED');
  // None of synthetic-project paths exist: originals are admission pins plus
  // saved UTF8 source; no current installation/version probe can succeed.
  assert.equal(f.verify().original_pixel_parity, 'NOT_PROVEN');
});

// These preserve the original admission hash deliberately so they qualify the
// HTML structure checker separately from the preceding stale-byte controls.
function rePinHtml(f, html) {
  const pin = f.inventory.find(row => row.path === resolve(f.root, 'public/index.html'));
  Object.assign(pin, { bytes: Buffer.byteLength(html), sha256: digest(html) });
  Object.assign(f.w.dom, { html_source: html, html_sha256: pin.sha256, ids: [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]).sort() });
  f.refresh();
}
for (const [name, mutate] of [
  ['duplicate static IDs', html => html.replace('id="btn-start"', 'id="game"')],
  ['missing static canvas', html => html.replace('id="game"', 'id="not-game"')],
  ['wrong canvas tabindex', html => html.replace('tabindex="0"', 'tabindex="1"')],
  ['unhidden static frame error', html => html.replace('id="frame-error" hidden', 'id="frame-error"')],
  ['missing frame error children', html => html.replace(/\s*<button type="button" data-frame-error-continue hidden>[^<]+<\/button>/, '')],
  ['wrong minigame hierarchy', html => html.replace('id="panels"', 'id="not-panels"')],
  ['broken static nesting', html => html.replace('</main>', '</aside>')],
  ['incomplete static HTML', html => html.replace('</html>', '')],
]) test('independent HTML parse rejects ' + name + ' even with corresponding original pin', t => {
  const f = buildSyntheticBootFixture(t); rePinHtml(f, mutate(publicHtml)); assert.throws(f.verify);
});

test('observed title renderer receipt is only a weak surface correlation with zero game credit', t => {
  const f = buildSyntheticBootFixture(t);
  f.w.receipts = [{ index: 0, kind: 'renderer-request', screen: 'title', request: 1, session_id: null, map_id: null,
    clock_ms: START + STEP, completed_clock_ms: START + STEP, status: 'painted', causal_current: true,
    requested_order: 1, completed_order: 2,
    raw_result: { status: 'painted' }, post_session_id: null, post_map_id: null, post_request: 1 }];
  // Explicit construction: splash capture, request, complete, title captures.
  f.w.rows.slice(1).forEach((row, i) => { row.observation_order = i + 3; });
  f.w.rows.slice(1).forEach(row => { row.observed_renderer_receipt = 0; }); f.refresh();
  const out = f.verify(); assert.equal(out.game_pixel_credit, 0); assert.ok(out.web_surfaces.every(row => row.pixel_credit === 'SURFACE_OBSERVATION_ONLY'));
});
test('future title renderer completion cannot be credited to an earlier captured surface', t => {
  const f = buildSyntheticBootFixture(t);
  f.w.receipts = [{ index: 0, kind: 'renderer-request', screen: 'title', request: 1, session_id: null, map_id: null,
    clock_ms: START + STEP, completed_clock_ms: START + STEP * 2, status: 'painted', causal_current: true,
    requested_order: 1, completed_order: 3,
    raw_result: 'painted', post_session_id: null, post_map_id: null, post_request: 1 }];
  // Splash, request, first title capture, later completion, final captures.
  f.w.rows[1].observation_order = 2; f.w.rows[2].observation_order = 4; f.w.rows[3].observation_order = 5;
  f.w.rows.slice(1).forEach(row => { row.observed_renderer_receipt = 0; }); f.refresh(); assert.throws(f.verify, /Exact latest completed weak paint correlation/);
});
test('manifest image hash must match original admitted image even if both resource/source are stored', t => {
  const f = buildSyntheticBootFixture(t), asset = { path: resolve(f.root, 'public/assets/images/synthetic.png'), bytes: 19, sha256: digest('wrong image'), url: 'assets/images/synthetic.png' };
  f.inventory.push({ path: asset.path, bytes: asset.bytes, sha256: asset.sha256 }); f.w.assets.push(asset); f.refresh(); assert.throws(f.verify);
});
test('saved image path may not escape its owned job directory', t => {
  const f = buildSyntheticBootFixture(t); f.w.rows[0].image = { ...f.w.rows[0].image, path: resolve(f.directory, '../outside.png') }; f.refresh(); assert.throws(f.verify);
});
function constructSameClockBootTimeline(f) {
  const receipt = index => ({ index, kind: 'renderer-request', screen: 'title', request: 1, session_id: null, map_id: null,
    clock_ms: START + STEP, completed_clock_ms: START + STEP, status: 'painted', causal_current: true,
    raw_result: 'painted', post_session_id: null, post_map_id: null, post_request: 1 });
  const first = receipt(0), later = receipt(1); f.w.receipts = [first, later];
  // Explicit construction: splash; first request/complete; title capture;
  // new request/complete at that same clock; the later title/final captures.
  const events = [['capture', f.w.rows[0]], ['request', first], ['complete', first], ['capture', f.w.rows[1]],
    ['request', later], ['complete', later], ['capture', f.w.rows[2]], ['capture', f.w.rows[3]]];
  for (const [order, [kind, value]] of events.entries()) value[{ capture: 'observation_order', request: 'requested_order', complete: 'completed_order' }[kind]] = order;
  f.w.rows[1].observed_renderer_receipt = 0; f.w.rows[2].observed_renderer_receipt = f.w.rows[3].observed_renderer_receipt = 1;
  f.refresh(); return { first, later, before: f.w.rows[1], after: f.w.rows[2] };
}
test('same-clock future boot paint completion cannot displace the correctly observed earlier receipt', t => {
  const f = buildSyntheticBootFixture(t), events = constructSameClockBootTimeline(f); assert.equal(events.before.clock_ms, events.later.completed_clock_ms);
  assert.ok(events.before.observation_order < events.later.completed_order); assert.equal(f.verify().diagnostic_observed, true);
});
test('same-clock future boot receipt promotion is rejected by exact-latest correlation', t => {
  const f = buildSyntheticBootFixture(t), events = constructSameClockBootTimeline(f); events.before.observed_renderer_receipt = 1; f.refresh();
  assert.throws(f.verify, /Exact latest completed weak paint correlation/);
});
test('completed earlier boot receipt cannot hide the correctly latest later paint', t => {
  const f = buildSyntheticBootFixture(t), events = constructSameClockBootTimeline(f); events.after.observed_renderer_receipt = 0; f.refresh();
  assert.throws(f.verify, /Exact latest completed weak paint correlation/);
});
test('missing boot receipt request/completion orders are rejected from a passing ordered fixture', t => {
  for (const field of ['requested_order', 'completed_order']) {
    const f = buildSyntheticBootFixture(t); constructSameClockBootTimeline(f); assert.equal(f.verify().diagnostic_observed, true);
    delete f.w.receipts[0][field]; f.refresh(); assert.throws(f.verify, /order/i);
  }
});
