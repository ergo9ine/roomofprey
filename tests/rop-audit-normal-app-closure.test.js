// Pure source extraction and synthetic lexical fixtures. No product execution,
// native guest, FP/image decoder, real browser or linked product imports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { extractNormalAppClosure, validateNormalAppClosure, freeNames,
  NORMAL_APP_ROOTS, NORMAL_APP_EXCLUDED, NORMAL_APP_AUDIO_EFFECTS } from '../tools/rop-audit/rop1-normal-app-closure.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const fixtureOptions = roots => ({ roots, includeRegistrations: false });
const actualSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
let actualManifest;
const actual = () => actualManifest ??= extractNormalAppClosure(actualSource);

test('actual keyboard release owner is included and missing or duplicated registration fails closed', () => {
  const keyup = actual().registrations.find(unit => unit.name === 'global-keyup');
  assert.ok(keyup.text.includes('releaseNativeRoomKey(action, event)'), 'keyup releases the stored native room key when the released code matches (GameFrame_KeyReleased)');
  assert.throws(() => extractNormalAppClosure(actualSource.replace(keyup.text, '')),
    /Exactly one actual registration required: global-keyup/);
  assert.throws(() => extractNormalAppClosure(actualSource + '\n' + keyup.text),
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
  const manifest = actual();
  assert.equal(manifest.status, 'SOURCE_CLOSURE_COMPILED_NOT_EXECUTED');
  assert.equal(manifest.configuration.profile, 'boot-first-room');
  assert.deepEqual(manifest.configuration.roots, NORMAL_APP_ROOTS);
  const names = new Set(manifest.units.flatMap(u => u.names));
  for (const name of ['boot', 'fetchJson', 'splashOwnerTick', 'enterStartupSplash', 'handoffSplashToTitle',
    'renderer', 'manifest', 'maps', 'sprites', 'bitmapFont', 'screen', 'request', 'session', 'titleFreshFlow', 'enterGame'])
    assert.ok(names.has(name), `Missing real app declaration ${name}`);
  assert.equal(manifest.supplied.includes('renderer'), false);
  assert.equal(manifest.excluded.includes('boot'), false);
  assert.equal(manifest.boot_boundary.original_boot_executed, false);
  for (const unit of [...manifest.units, ...manifest.registrations]) {
    assert.equal(unit.text, actualSource.slice(unit.start, unit.end));
    assert.equal(unit.sha256, sha(unit.text));
  }
  assert.ok(manifest.initializers.every((u, i, rows) => i === 0 || rows[i - 1].start < u.start));
});

test('actual DOM owners and installers are exact registered units, not invented handlers/boot calls', () => {
  const manifest = actual();
  assert.deepEqual(manifest.registrations.map(u => u.name), ['renderer-effects-host', 'canvas-pointerdown',
    'installBackGestureClr', 'installMarginTouchClamp', 'installGhostClickFilter', 'installFocusModality', 'global-keydown', 'global-keyup', 'series-entry-gate']);
  const entry = manifest.registrations.find(u => u.name === 'series-entry-gate');
  assert.match(entry.text, /^if \(GAME_SELECTION\.selector\)/);
  assert.match(entry.text, /boot\(\);/);
  assert.ok(entry.dependencies.includes('boot'));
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
  const receipt = validateNormalAppClosure(actualSource, actual());
  assert.ok(receipt.units > 0 && receipt.imports > 0 && receipt.registrations === 9);
  assert.equal(receipt.game_execution_proven, false); assert.equal(receipt.boot_proven, false);
  const clocks = actual().clock_inventory;
  assert.ok(clocks.clock_references.length > 0 && clocks.async_functions.length > 0 && clocks.awaits.length > 0);
  assert.equal(actual().boot_boundary.splash_handoff_proven, false);
  assert.equal(actual().boot_boundary.audio_playback_proven, false);
});
