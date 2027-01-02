// Pure source extraction and synthetic lexical fixtures. No product execution,
// native guest, FP/image decoder, real browser or linked product imports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractNormalAppClosure, validateNormalAppClosure, freeNames,
  NORMAL_APP_EXCLUDED, NORMAL_APP_AUDIO_EFFECTS } from '../tools/rop-audit/rop1-normal-app-closure.mjs';
import { ROP1_HOST_FILES } from '../tools/rop-audit/pack-config.mjs';
import { extractNormalPackSourceClosure, validateNormalPackSourceClosure } from '../tools/rop-audit/rop1-normal-realm.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const fixtureOptions = roots => ({ roots, includeRegistrations: false });
const root = resolve(import.meta.dirname, '..');
const packSource = path => readFileSync(resolve(root, path), 'utf8');
const laneClosure = (path, roots) => extractNormalAppClosure(packSource(path), fixtureOptions(roots));

test('actual keyboard release owner is included and missing or duplicated registration fails closed', () => {
  const lanePath = 'src/packs/rop1/adapters/keyboard-router.js', laneSource = packSource(lanePath);
  const manifest = laneClosure(lanePath, ['installRop1KeyboardRouterLane']);
  const keyup = manifest.units.find(unit => unit.name === 'handleDocumentKeyUp');
  assert.ok(keyup, 'Actual modular keyboard keyup owner extracted');
  assert.ok(keyup.text.includes("callLane(c, 'releaseNativeRoomKey', action, event)"), 'keyup releases the stored native room key when the released code matches (GameFrame_KeyReleased)');
  assert.equal(keyup.text, laneSource.slice(keyup.start, keyup.end));
  assert.equal(keyup.sha256, sha(keyup.text));
  assert.ok(laneSource.includes("listenDocument(c, doc, 'keyup', (event) => handleDocumentKeyUp(c, event));"));
  const actualRegistrations = `function root() { return boot; }
const canvas = { addEventListener() {} };
const renderer = { setEffectsHost() {} };
const GAME_SELECTION = { selector: false };
function boot() {}
function installBackGestureClr() {}
function installMarginTouchClamp() {}
function installGhostClickFilter() {}
function installFocusModality() {}
document.addEventListener('keydown', function keydown() {});
document.addEventListener('keyup', function release() {});
canvas.addEventListener('pointerdown', function pointer() {});
installBackGestureClr();
installMarginTouchClamp();
installGhostClickFilter();
try { installFocusModality(); } catch (error) {}
renderer.setEffectsHost({});
if (GAME_SELECTION.selector) { boot(); } else { startRoP2(); }
`;
  const synthetic = extractNormalAppClosure(actualRegistrations, { roots: ['root'] });
  assert.equal(synthetic.registrations.length, 9);
  const registration = synthetic.registrations.find(unit => unit.name === 'global-keyup');
  assert.throws(() => extractNormalAppClosure(actualRegistrations.replace(registration.text, ''), { roots: ['root'] }),
    /Exactly one actual registration required: global-keyup/);
  assert.throws(() => extractNormalAppClosure(actualRegistrations + '\n' + registration.text, { roots: ['root'] }),
    /Exactly one actual registration required: global-keyup/);
});

test('lexical free names exclude locals, labels, property names, catch parameters and destructuring locals', () => {
  assert.deepEqual(freeNames(`function root({ value }, other) {
    const [local] = other; try { label: for (let i=0; i<1; i++) { if (local) break label; } }
    catch (error) { return error; } return target.value + value + local;
  }`), ['target']);
});

test('whole declaration preserves const/let/var, initializer order, undefined and explicit absence', () => {
  const source = 'var a;\nlet b = undefined;\nconst c = 1, d = c + 1;\nfunction root() { return [a, b, c, d]; }';
  const manifest = extractNormalAppClosure(source, fixtureOptions(['root']));
  assert.deepEqual(manifest.initializers.map(u => [u.declaration_kind, u.text]), [
    ['var', 'var a;'], ['let', 'let b = undefined;'], ['const', 'const c = 1, d = c + 1;'],
  ]);
  assert.deepEqual(manifest.initializers[0].declarators.map(d => [d.has_initializer, d.initializer]), [[false, null]]);
  assert.equal(manifest.initializers[1].declarators[0].initializer.text, 'undefined');
  assert.deepEqual(manifest.initializers[2].names, ['c', 'd']);
  assert.equal(manifest.lexical_binding_policy, 'EXECUTE_EXACT_DECLARATIONS_IN_SHARED_LEXICAL_REALM_NOT_CTX_PROPERTIES');
});

test('synthetic exact declarations retain lexical binding semantics instead of ctx property assignments', () => {
  const source = 'let n; const fixed = 2; let count = 0; function root() { count += fixed; return [n, count]; }';
  const manifest = extractNormalAppClosure(source, fixtureOptions(['root'])), context = vm.createContext({});
  for (const unit of manifest.functions) vm.runInContext(`'use strict';\n${unit.text}`, context, { filename: `synthetic:${unit.name}` });
  for (const unit of manifest.initializers) vm.runInContext(`'use strict';\n${unit.text}`, context, { filename: `synthetic:${unit.name}` });
  assert.equal(Object.hasOwn(context, 'fixed'), false);
  assert.equal(Object.hasOwn(context, 'count'), false);
  assert.deepEqual(Array.from(vm.runInContext('root()', context)), [undefined, 2]);
  assert.throws(() => vm.runInContext('fixed = 7;', context), /constant variable/);
});

test('source offsets, Unicode bytes, locations and exact hashes remain original, including CRLF', () => {
  const source = '// 한글😀\r\nexport const value = "한글";\r\nfunction root() { return value; }';
  const manifest = extractNormalAppClosure(source, fixtureOptions(['root']));
  assert.equal(manifest.source_bytes, Buffer.byteLength(source));
  assert.equal(manifest.source_utf16_length, source.length);
  const init = manifest.initializers[0];
  assert.equal(init.exported, true);
  assert.equal(init.text, 'const value = "한글";');
  assert.equal(init.start, source.indexOf('const value'));
  assert.equal(init.line, 2); assert.equal(init.column, 7);
  for (const unit of manifest.units) {
    assert.equal(unit.text, source.slice(unit.start, unit.end));
    assert.equal(unit.sha256, sha(unit.text));
  }
});

test('selected imports retain exact specifier, statement, source and exported name without importing', () => {
  const source = 'import Default, { original as alias, "non-identifier" as named } from "./never-run.js";\n'
    + 'import * as namespace from "./also-never-run.js";\nfunction root() { return [Default, alias, named, namespace]; }';
  const manifest = extractNormalAppClosure(source, fixtureOptions(['root']));
  assert.deepEqual(manifest.imports.map(r => [r.name, r.exported]), [
    ['Default', 'default'], ['alias', 'original'], ['named', 'non-identifier'], ['namespace', '*'],
  ]);
  for (const row of manifest.imports) {
    assert.equal(row.text, source.slice(row.start, row.end));
    assert.equal(row.declaration.text, source.slice(row.declaration.start, row.declaration.end));
    assert.equal(row.sha256, sha(row.text));
  }
});

test('duplicate top-level bindings are rejected by either declaration index or module parser', () => {
  assert.throws(() => extractNormalAppClosure('var same; var same; function root() { return same; }', fixtureOptions(['root'])), /Duplicate top-level/);
  assert.throws(() => extractNormalAppClosure('var same; function same() {} function root() { return same; }', fixtureOptions(['root'])), /Duplicate top-level|already been declared/);
});

test('unbound and destructured or class dependencies fail instead of fabricating bindings', () => {
  assert.throws(() => extractNormalAppClosure('function root() { return missing; }', fixtureOptions(['root'])), /Unbound actual/);
  assert.throws(() => extractNormalAppClosure('const { field: alias } = object; function root() { return alias; }', fixtureOptions(['root'])), /Unsupported destructured/);
  assert.throws(() => extractNormalAppClosure('class C {} function root() { return C; }', fixtureOptions(['root'])), /Unsupported class/);
  assert.doesNotThrow(() => extractNormalAppClosure('const { unused } = missing; function root() { return 1; }', fixtureOptions(['root'])));
});

test('a source binding shadows an intrinsic name and includes the actual declaration', () => {
  const source = 'const Math = { value: 2 }; function root() { return Math.value; }';
  const manifest = extractNormalAppClosure(source, fixtureOptions(['root']));
  assert.equal(manifest.initializers[0].name, 'Math');
  assert.equal(manifest.intrinsics.includes('Math'), false);
});

test('unsupported owners demand throw boundaries and audio demands explicit excluded recording', () => {
  const source = 'function root() { mountMinigame(1); saveToSlot(2); ensureCreditsOwner(); startRoP2(); unlockAudio(); }';
  const manifest = extractNormalAppClosure(source, fixtureOptions(['root']));
  assert.deepEqual(manifest.excluded, ['ensureCreditsOwner', 'mountMinigame', 'saveToSlot', 'startRoP2']);
  assert.ok(manifest.excluded_bindings.every(row => row.binding_policy === 'THROW_ON_INVOCATION'));
  assert.deepEqual(manifest.side_effects, ['unlockAudio']);
  assert.equal(manifest.audio_effect_bindings[0].binding_policy, 'RECORD_EXCLUDED_AUDIO_NOT_PLAYED');
  assert.ok(NORMAL_APP_EXCLUDED.includes('planFreshReplacement'));
  assert.ok(NORMAL_APP_AUDIO_EFFECTS.includes('ensureTrack'));
});

test('cross-pack imports, mixed boundary declarations and invalid compiler options fail closed', () => {
  assert.throws(() => extractNormalAppClosure('import { foo } from "./game/rop2/boot.js"; function root() { return foo; }', fixtureOptions(['root'])), /other-pack import/);
  assert.throws(() => extractNormalAppClosure('let audioOwner = {}, actual = 1; function root() { return actual; }', fixtureOptions(['root'])), /Mixed supplied/);
  assert.throws(() => extractNormalAppClosure('const document = {}; function root() { return document; }', fixtureOptions(['root'])), /shadowed platform/);
  assert.throws(() => extractNormalAppClosure('function root() {}', fixtureOptions(['root', 'root'])), /Duplicate closure root/);
  assert.throws(() => extractNormalAppClosure('function root() {}', { roots: ['root'], includeRegistrations: 1 }));
});

test('actual boot profile keeps resource declarations, renderer and real startup owners', () => {
  const lanes = {
    boot: ['src/packs/rop1/adapters/boot.js', ['bootRop1Host', 'installRop1BootLane']],
    titleFront: ['src/packs/rop1/adapters/title-front.js', ['installRop1TitleFrontLane']],
    sessionActions: ['src/packs/rop1/adapters/session-actions.js', ['installRop1SessionActionsLane']],
    state: ['src/packs/rop1/adapters/state.js', ['createRop1HostState', 'createRop1HostContextBase']],
  };
  const sources = {}, manifests = {};
  for (const [key, [path, roots]] of Object.entries(lanes)) {
    sources[key] = packSource(path);
    manifests[key] = extractNormalAppClosure(sources[key], fixtureOptions(roots));
  }
  for (const [key, manifest] of Object.entries(manifests)) {
    assert.equal(manifest.status, 'SOURCE_CLOSURE_COMPILED_NOT_EXECUTED');
    assert.equal(manifest.configuration.profile, 'boot-first-room');
    assert.equal(manifest.boot_boundary.original_boot_executed, false);
    assert.equal(manifest.lexical_binding_policy, 'EXECUTE_EXACT_DECLARATIONS_IN_SHARED_LEXICAL_REALM_NOT_CTX_PROPERTIES');
    for (const unit of [...manifest.units, ...manifest.registrations]) {
      assert.equal(unit.text, sources[key].slice(unit.start, unit.end));
      assert.equal(unit.sha256, sha(unit.text));
    }
    assert.ok(manifest.initializers.every((u, i, rows) => i === 0 || rows[i - 1].start < u.start));
  }
  const names = new Set(Object.values(manifests).flatMap(manifest => manifest.units.flatMap(unit => unit.names)));
  for (const name of ['bootRop1Host', 'fetchBootJson', 'splashOwnerTick', 'enterStartupSplash', 'handoffSplashToTitle', 'titleFreshFlow'])
    assert.ok(names.has(name), `Missing real modular startup owner ${name}`);
  const corpus = Object.values(sources).join('\n');
  for (const name of ['renderer', 'manifest', 'maps', 'sprites', 'bitmapFont', 'screen', 'request', 'session', 'enterGame'])
    assert.match(corpus, new RegExp(`\\b${name}\\b`, 'u'), `Missing real modular resource/state declaration ${name}`);
  assert.equal(manifests.state.supplied.includes('renderer'), false);
  assert.equal(manifests.boot.excluded.includes('bootRop1Host'), false);
});

test('actual DOM owners and installers are exact registered units, not invented handlers/boot calls', () => {
  const registrations = [
    ['renderer-effects-host', 'src/packs/rop1/adapters/boot.js', 'renderer.setEffectsHost({'],
    ['canvas-pointerdown', 'src/packs/rop1/adapters/session.js', "canvas.addEventListener('pointerdown', onPointerDown);"],
    ['installBackGestureClr', 'src/packs/rop1/adapters/input-router.js', 'installBackGestureClr(c);'],
    ['installMarginTouchClamp', 'src/packs/rop1/adapters/input-router.js', 'installMarginTouchClamp(c);'],
    ['installGhostClickFilter', 'src/packs/rop1/adapters/input-router.js', 'installGhostClickFilter(c);'],
    ['installFocusModality', 'src/packs/rop1/adapters/chrome-frame.js', 'installFocusModality(docOf(c), c);'],
    ['global-keydown', 'src/packs/rop1/adapters/keyboard-router.js', "listenDocument(c, doc, 'keydown', (event) => handleDocumentKeyDown(c, event));"],
    ['global-keyup', 'src/packs/rop1/adapters/keyboard-router.js', "listenDocument(c, doc, 'keyup', (event) => handleDocumentKeyUp(c, event));"],
    ['series-entry-gate', 'src/entry.js', 'await bootPack1({ search: location.search, patchMode });'],
  ];
  const corpusPaths = new Set([...ROP1_HOST_FILES, 'src/entry.js']), sources = new Map();
  assert.equal(registrations.length, 9);
  for (const [name, path, snippet] of registrations) {
    assert.ok(corpusPaths.has(path), `Unowned registration target for ${name}: ${path}`);
    const source = sources.get(path) ?? packSource(path); sources.set(path, source);
    assert.equal(source.split(snippet).length - 1, 1, `Exactly one actual modular registration required: ${name}`);
  }
  assert.throws(() => extractNormalAppClosure('function root() {}', { roots: ['root'] }), /Exactly one actual registration/);
});

test('full-source clock inventory distinguishes local shadowing, callbacks, async and every await', () => {
  const source = 'async function root() { const n = Date.now(); await work(); '
    + 'requestAnimationFrame(function next(t) { return performance.now() + t; }); return new Date(n); }\n'
    + 'function shadow(Date, performance) { return Date.now() + performance.now(); }\nfunction work() {}';
  const manifest = extractNormalAppClosure(source, fixtureOptions(['root'])), clocks = manifest.clock_inventory;
  assert.deepEqual(clocks.calls.map(r => r.name), ['Date.now', 'requestAnimationFrame', 'performance.now', 'Date']);
  const nested = clocks.calls.find(r => r.name === 'performance.now');
  assert.deepEqual(nested.functions.map(r => r.name), ['root', 'next']);
  assert.equal(clocks.async_functions.length, 1);
  assert.equal(clocks.awaits.length, 1);
  assert.equal(clocks.awaits[0].text, 'await work()');
  assert.equal(clocks.imported_module_clocks.startsWith('NOT_ANALYZED'), true);
});

test('regeneration independently rejects source, offset, text, hash, option and boundary manifest forgery', () => {
  const source = 'const n = 1; function root() { return n; }', options = fixtureOptions(['root']);
  const manifest = extractNormalAppClosure(source, options);
  assert.equal(validateNormalAppClosure(source, manifest, options).status, 'SOURCE_CLOSURE_REGENERATED_AND_MATCHED');
  for (const mutate of [m => m.units[0].start++, m => m.units[0].text += ' ', m => m.units[0].sha256 = '0'.repeat(64),
    m => m.configuration.roots = ['unknown'], m => m.boot_boundary.original_boot_executed = true,
    m => m.clock_inventory.unknown_async_boundaries = 'complete']) {
    const forged = structuredClone(manifest); mutate(forged);
    assert.throws(() => validateNormalAppClosure(source, forged, options), /source-extraction manifest differs/);
  }
  assert.throws(() => validateNormalAppClosure(source + '\n', manifest, options), /source-extraction manifest differs/);
});

test('actual regenerated manifest is bounded source evidence, never a game/boot/pixel success receipt', () => {
  const rows = ROP1_HOST_FILES.map(path => {
    const bytes = readFileSync(resolve(root, path));
    const source = bytes.toString('utf8');
    assert.ok(Buffer.from(source).equals(bytes), `Exact UTF8 modular Pack-1 source required: ${path}`);
    return { path: path.replace(/^src\//, ''), bytes: bytes.length, sha256: sha(source) };
  });
  const manifest = extractNormalPackSourceClosure(rows);
  const receipt = validateNormalPackSourceClosure(manifest, rows);
  assert.equal(receipt.status, 'MODULAR_PACK1_SOURCE_METADATA_MATCHED');
  assert.equal(receipt.files, 21);
  assert.equal(manifest.files.length, 21);
  assert.equal(manifest.entry, 'packs/rop1/index.js');
  for (const row of manifest.files) {
    const source = readFileSync(resolve(root, 'src', row.path), 'utf8');
    assert.equal(row.bytes, Buffer.byteLength(source));
    assert.equal(row.sha256, sha(source));
  }
  const bootSource = packSource('src/packs/rop1/adapters/boot.js'), stateSource = packSource('src/packs/rop1/adapters/state.js');
  const bootOptions = fixtureOptions(['bootRop1Host', 'installRop1BootLane']);
  const stateOptions = fixtureOptions(['createRop1HostState', 'createRop1HostContextBase']);
  const bootClosure = extractNormalAppClosure(bootSource, bootOptions);
  const stateClosure = extractNormalAppClosure(stateSource, stateOptions);
  const bootReceipt = validateNormalAppClosure(bootSource, bootClosure, bootOptions);
  const stateReceipt = validateNormalAppClosure(stateSource, stateClosure, stateOptions);
  assert.ok(bootReceipt.units > 0 && bootReceipt.imports > 0 && stateReceipt.units > 0 && stateReceipt.imports > 0);
  assert.ok(stateClosure.clock_inventory.clock_references.length > 0);
  assert.ok(bootClosure.clock_inventory.async_functions.length > 0 && bootClosure.clock_inventory.awaits.length > 0);
  for (const entry of [bootReceipt, stateReceipt]) {
    assert.equal(entry.game_execution_proven, false); assert.equal(entry.boot_proven, false);
  }
  for (const closure of [bootClosure, stateClosure]) {
    assert.equal(closure.boot_boundary.original_boot_executed, false);
    assert.equal(closure.boot_boundary.splash_handoff_proven, false);
    assert.equal(closure.boot_boundary.audio_playback_proven, false);
  }
});
