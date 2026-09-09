import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { parse } from 'espree';

// Source-only helpers and fake buffers. Never import the audit worker, load a
// native guest, start fingerprint/CPU jobs, or create a real software Canvas.
const source = readFileSync(new URL('../tools/rop-audit/rop1-mini-popup-pixel-cpu-audit.mjs', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const exports = new Map(ast.body.filter(n => n.type === 'ExportNamedDeclaration' && n.declaration?.type === 'FunctionDeclaration')
  .map(n => [n.declaration.id.name, n]));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const plain = value => JSON.parse(JSON.stringify(value));
const helperNames = ['parseMiniPopupPixelOptions', 'popupPrimitiveShot', 'savePopupPrimitiveShot', 'popupPrimitiveCoverage', 'emitMiniPopupPhase'];
function helpers(overrides = {}) {
  const ctx = { assert, resolve, sha, POPUP_PHASES: [0, 1, 2, 6, 7], console,
    saveNativeFrame() { throw new Error('real native writer forbidden'); },
    writeFileSync() { throw new Error('real filesystem writer forbidden'); },
    readFileSync() { throw new Error('real artifact reader forbidden'); }, ...overrides };
  vm.createContext(ctx);
  for (const name of helperNames) {
    const n = exports.get(name); assert.ok(n);
    vm.runInContext(source.slice(n.declaration.range[0], n.declaration.range[1]), ctx);
  }
  return ctx;
}
const directory = resolve('synthetic-popup-fixture');
function metadata(allShots = true) {
  const h = helpers(), rows = [];
  for (let id = 0; id < 7; id++) for (const phase of [0, 1, 2, 6, 7]) for (const popup of [0, 2, 3]) {
    const index = rows.length, row = { index, label: `${id}-${popup}-${phase}`, id, popup, phase, frame: phase };
    const shot = h.popupPrimitiveShot(directory, id, popup, phase, allShots);
    if (shot) row.screenshots = { ...shot, original_sha256: 'a'.repeat(64), web_sha256: 'b'.repeat(64) };
    rows.push(row);
  }
  return { h, rows, nativeArtifacts: Array.from({ length: 7 }, (_, id) => ({ id })) };
}

test('popup all-shots: unchanged primitive command generator and native verifier bytes', () => {
  for (const [name, expected] of [
    ['popupPrimitiveCommands', '31767c406d69d4fbc97668177937138e3ffa038f3bc550ddd7b855c0131b0a21'],
    ['verifyPopupPrimitive', 'aaa2760081361e9eebcaacecb7def5182effb263216f5d5abd15b06fdef721a3'],
  ]) {
    const n = exports.get(name); assert.equal(sha(source.slice(n.range[0], n.range[1])), expected);
  }
  assert.match(source, /export const POPUP_PHASES = \[0, 1, 2, 6, 7\];/);
  assert.match(source, /export const POPUP_BG = \[56, 132, 216\];/);
});

test('popup all-shots: legacy CLI and boolean-only opt-in', () => {
  const h = helpers();
  assert.deepEqual(plain(h.parseMiniPopupPixelOptions(['--output', 'new.json'])), { output: 'new.json', allShots: false });
  for (const args of [['--output', 'new.json', '--all-shots'], ['--all-shots', '--output', 'new.json']])
    assert.deepEqual(plain(h.parseMiniPopupPixelOptions(args)), { output: 'new.json', allShots: true });
});

test('popup all-shots: no duplicate, root override, supplied recipe, missing value, or boolean value', () => {
  const h = helpers();
  for (const args of [[], ['--output'], ['--output', ''], ['--output', '--all-shots'],
    ['--output', 'a', '--output', 'b'], ['--output', 'a', '--all-shots', '--all-shots'],
    ['--output', 'a', '--all-shots', 'true'], ['--output', 'a', '--root', 'elsewhere'],
    ['--output', 'a', '--cases', 'new'], ['--output', 'a', '--native-audit', 'cache']])
    assert.throws(() => h.parseMiniPopupPixelOptions(args));
  assert.throws(() => h.parseMiniPopupPixelOptions('--output a'));
});

test('popup all-shots: exactly 105 canonical indices and 210 distinct PNG names', () => {
  const { rows } = metadata();
  assert.equal(rows.length, 105);
  assert.deepEqual(rows.map(r => r.screenshots.index), Array.from({ length: 105 }, (_, i) => i));
  assert.equal(new Set(rows.flatMap(r => [r.screenshots.original, r.screenshots.web])).size, 210);
  assert.equal(rows[0].screenshots.original, resolve(directory, 'popup-000-0-0-0-native.png'));
  assert.equal(rows[104].screenshots.web, resolve(directory, 'popup-104-6-3-7-web.png'));
  assert.equal(rows[63].screenshots.label, '4-0-1');
});

test('popup all-shots: default still saves only the same legacy pair', () => {
  const { h, rows, nativeArtifacts } = metadata(false), saved = rows.filter(r => r.screenshots);
  assert.equal(saved.length, 1); assert.equal(saved[0].index, 63);
  assert.equal(saved[0].screenshots.original, resolve(directory, 'popup-native.png'));
  assert.equal(saved[0].screenshots.web, resolve(directory, 'popup-web.png'));
  assert.deepEqual(plain(h.popupPrimitiveCoverage(rows, nativeArtifacts)), { complete: true, screenshot_pairs: 1, png_files: 2 });
});

test('popup all-shots: invalid matrix identities and nonboolean option are rejected', () => {
  const h = helpers();
  for (const args of [[-1, 0, 0], [7, 0, 0], [1.5, 0, 0], [0, 1, 0], [0, 0, 3], [0, 0, 8]])
    assert.throws(() => h.popupPrimitiveShot(directory, ...args, true));
  assert.throws(() => h.popupPrimitiveShot(directory, 0, 0, 0, 1));
});

test('popup all-shots: fake writer records every pair with actual fake-buffer hashes and wx', () => {
  const files = new Map(), nativeCalls = [], webCalls = [], api = { synthetic: true };
  const h = helpers({
    saveNativeFrame(actualApi, observation, path) {
      assert.equal(actualApi, api); assert.equal(files.has(path), false);
      const bytes = Buffer.from(`not-a-PNG-native-fixture:${observation.frame}`);
      files.set(path, bytes); nativeCalls.push(path);
    },
    writeFileSync(path, bytes, options) {
      assert.deepEqual(plain(options), { flag: 'wx' }); assert.equal(files.has(path), false);
      files.set(path, bytes); webCalls.push(path);
    },
    readFileSync(path) { assert.ok(files.has(path)); return files.get(path); },
  });
  for (const row of metadata().rows) {
    const observation = { frame: row.label };
    const canvas = { toBuffer(format) { assert.equal(format, 'image/png'); return Buffer.from(`not-a-PNG-web-fixture:${row.label}`); } };
    const shot = h.popupPrimitiveShot(directory, row.id, row.popup, row.phase, true);
    const actual = h.savePopupPrimitiveShot(shot, api, observation, canvas);
    assert.equal(actual.original_sha256, sha(files.get(actual.original)));
    assert.equal(actual.web_sha256, sha(files.get(actual.web)));
    for (const key of ['index', 'label', 'id', 'popup', 'phase']) assert.equal(actual[key], row[key]);
  }
  assert.equal(nativeCalls.length, 105); assert.equal(webCalls.length, 105); assert.equal(files.size, 210);
});

test('popup all-shots: writer identity mismatch and write failure fail closed', () => {
  const h = helpers(), shot = h.popupPrimitiveShot(directory, 0, 0, 0, true);
  assert.throws(() => h.savePopupPrimitiveShot(shot, {}, { frame: '0-2-0' }, {}));
  let originals = 0;
  const failing = helpers({ saveNativeFrame() { originals++; }, writeFileSync() { throw new Error('synthetic wx failure'); } });
  assert.throws(() => failing.savePopupPrimitiveShot(shot, {}, { frame: shot.label }, { toBuffer() { return Buffer.from('fake'); } }), /synthetic wx failure/);
  assert.equal(originals, 1, 'earlier original write is not hidden, retried, or overwritten');
});

test('popup all-shots: complete matrix is distinct from partial or forged coverage', () => {
  const { h, rows, nativeArtifacts } = metadata();
  assert.deepEqual(plain(h.popupPrimitiveCoverage(rows, nativeArtifacts, true)), { complete: true, screenshot_pairs: 105, png_files: 210 });
  const bad = mutate => { const copy = structuredClone(rows); mutate(copy); assert.equal(h.popupPrimitiveCoverage(copy, nativeArtifacts, true).complete, false); };
  bad(r => r.pop()); bad(r => { r[1] = r[0]; }); bad(r => { delete r[20].screenshots; });
  bad(r => { r[2].label = '6-3-7'; }); bad(r => { r[3].frame = 2; });
  bad(r => { r[4].screenshots.index = 0; }); bad(r => { r[5].screenshots.id = 6; });
  bad(r => { r[6].screenshots.original_sha256 = 'not-a-hash'; });
  bad(r => { r[7].screenshots.web = r[0].screenshots.web; });
  assert.equal(h.popupPrimitiveCoverage(rows, nativeArtifacts.slice(1), true).complete, false);
  assert.equal(h.popupPrimitiveCoverage(rows, [{ id: 6 }, ...nativeArtifacts.slice(1)], true).complete, false);
  assert.throws(() => h.popupPrimitiveCoverage([...rows, rows[0]], nativeArtifacts, true));
  assert.throws(() => h.popupPrimitiveCoverage(rows, nativeArtifacts, 'true'));
});

test('popup all-shots: stage receipts are observable without running a stage', () => {
  const h = helpers(), emitted = [];
  const phases = ['before-fingerprint-start', 'before-fingerprint-complete', 'native-start', 'native-complete',
    'web-start', 'web-id-complete', 'after-fingerprint-start', 'after-fingerprint-complete', 'result-complete'];
  for (const phase of phases) h.emitMiniPopupPhase(phase, { id: 4, audit_kind: 'forged', phase: 'forged' }, value => emitted.push(plain(value)));
  assert.deepEqual(emitted.map(r => r.phase), phases);
  assert.ok(emitted.every(r => r.audit_kind === 'original-arm-mini-popup-primitive-frame-comparison'));
  assert.throws(() => h.emitMiniPopupPhase('not-a-stage', {}, () => {}));
});

test('popup all-shots: real-run source keeps IDs, comparison, scope and completion gates', () => {
  const n = exports.get('runMiniPopupPixelAudit'), body = source.slice(n.range[0], n.range[1]);
  assert.match(body, /runAuditPool\(\[0, 1, 2, 3, 4, 5, 6\], 3/);
  assert.match(body, /nativeArtifacts\.push\(\{ id: j\.job,/);
  assert.match(body, /assert\.equal\(id, j\.job\)/);
  assert.match(body, /compare565\(nativeFrameBytes\(o\), ctx\.getImageData\(0, 0, 240, 400\)\.data\)/);
  assert.match(body, /!coverage\.complete \|\| rows\.length !== 105/);
  assert.match(body, /audit_kind: 'original-arm-mini-popup-primitive-frame-comparison', all_shots: allShots/);
  assert.match(body, /one synthetic RGB565 background/);
  assert.match(body, /some popup\/ID pairs are unreachable in normal play/);
  assert.match(body, /screenshotsUnchanged/);
  const oldShape = body.match(/runMiniPopupPixelAudit\(root, output, \{ allShots = false \} = \{\}\)/);
  assert.ok(oldShape, 'two-argument call remains valid and all-shots is opt-in');
});
