import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { parse } from 'espree';

// Source-only extraction and fake buffers: no worker import, native/Canvas,
// fingerprint, audit CLI, guest, product function, or real artifact write.
const source = readFileSync(new URL('../tools/rop-audit/rop1-lock-repeat-cpu-audit.mjs', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = new Map(ast.body.flatMap(n => n.type === 'ExportNamedDeclaration' && n.declaration?.type === 'FunctionDeclaration'
  ? [[n.declaration.id.name, n]] : n.type === 'FunctionDeclaration' ? [[n.id.name, n]] : []));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const plain = value => JSON.parse(JSON.stringify(value));
const helperNames = ['lockRepeatCpuPlans', 'parseLockRepeatCpuOptions', 'lockRepeatCaptureLayout', 'lockRepeatShotIndices',
  'lockRepeatShotDescriptors', 'saveLockRepeatShot', 'lockRepeatCaptureCoverage', 'lockRepeatEvidenceBudget'];
function helpers(overrides = {}) {
  const ctx = { assert, resolve, Buffer, sha,
    saveNativeFrame() { throw new Error('real native writer forbidden'); },
    writeFileSync() { throw new Error('real filesystem writer forbidden'); },
    readFileSync() { throw new Error('real artifact reader forbidden'); }, ...overrides };
  vm.createContext(ctx);
  for (const name of helperNames) { const n = functions.get(name); assert.ok(n); vm.runInContext(source.slice(n.declaration.range[0], n.declaration.range[1]), ctx); }
  return ctx;
}
const directory = resolve('synthetic-lock-fixture');
const plans = [4, 5, 6].flatMap(id => [
  { name: `${id}-touch-up-50`, id, index: id - 4, channel: 'touch', direction: 'up', period: 50, frames: 125 },
  { name: `${id}-touch-down-55`, id, index: id - 4, channel: 'touch', direction: 'down', period: 55, frames: 28 },
  { name: `${id}-key-up-55`, id, index: id - 4, channel: 'key', direction: 'up', period: 55, frames: 28 },
]);
function fixture(h, plan, allShots = true) {
  const layout = h.lockRepeatCaptureLayout(plan), rows = plain(layout.labels).map((label, i) => ({ label,
    index: layout.index_offset + i, frame_index: i, state_equal: true, different_pixels: 0, native_repeat_in_render: false }));
  const screenshots = plain(h.lockRepeatShotDescriptors(directory, plan, rows, allShots)).map(s => ({ ...s,
    original_sha256: 'a'.repeat(64), web_sha256: 'b'.repeat(64), original_bytes: 500, web_bytes: 400 }));
  return { rows, screenshots };
}

test('lock all-shots keeps exact original recipes, commands, heap projector and native validators', () => {
  for (const [name, expected] of [
    ['lockRepeatCpuPlans', 'f5c3c5ea8b095a6d1ba79d51a9c734bad44d42ff3e3c677ec84016e081110c3c'],
    ['lockRepeatCpuCommands', '5cff176379319d6feda6cd771c6e61ff6305ef0473ba88c1adc7f834cfab3bdf'],
    ['projectLockHeap', '166837f9a24d95ade86e4b5dd970ba97b448349da11cd12c870a8c9d117dddae'],
    ['lockCpuFrames', '6fe39429af692a8426d655b86ce42df104fa346ab6359cde3b3028eb589fbbbc'],
    ['verifyLockNative', '8cfa8c0d4db2eac1935fae0d6a10062c4f890f77b27b3cf4f61cf6edaeaa5bde'],
  ]) { const n = functions.get(name); assert.equal(sha(source.slice(n.range[0], n.range[1])), expected); }
  assert.deepEqual(plain(helpers().lockRepeatCpuPlans()), plans);
});

test('lock all-shots CLI is boolean opt-in and preserves the legacy options', () => {
  const h = helpers();
  assert.deepEqual(plain(h.parseLockRepeatCpuOptions(['--output', 'new.json'])), { output: 'new.json', nativeAudit: null, webViewRef: null, allShots: false });
  assert.deepEqual(plain(h.parseLockRepeatCpuOptions(['--all-shots', '--output', 'new.json', '--native-audit', 'old.json', '--web-view-ref', 'ref'])),
    { output: 'new.json', nativeAudit: 'old.json', webViewRef: 'ref', allShots: true });
  assert.equal(h.parseLockRepeatCpuOptions(['--output', 'new.json', '--all-shots']).allShots, true);
});

test('lock all-shots CLI rejects duplicate/unknown switches and boolean values', () => {
  const h = helpers();
  for (const args of [[], ['--output'], ['--output', ''], ['--output', '--all-shots'], ['--output', 'x', '--all-shots', 'true'],
    ['--output', 'x', '--all-shots', '--all-shots'], ['--output', 'x', '--output', 'y'],
    ['--output', 'x', '--native-audit'], ['--output', 'x', '--web-view-ref'], ['--root', 'x', '--output', 'y'], ['--cases', 'x', '--output', 'y']])
    assert.throws(() => h.parseLockRepeatCpuOptions(args));
  assert.throws(() => h.parseLockRepeatCpuOptions('--output x'));
});

test('lock all-shots fixed layout contains exactly 615 ordered raw frames', () => {
  const h = helpers(), layouts = plans.map(p => plain(h.lockRepeatCaptureLayout(p)));
  assert.deepEqual(layouts.map(l => l.labels.length), [132, 35, 35, 133, 36, 36, 134, 37, 37]);
  assert.deepEqual(layouts.map(l => l.index_offset), [0, 132, 167, 202, 335, 371, 407, 541, 578]);
  const shots = plans.flatMap(p => fixture(h, p).screenshots);
  assert.deepEqual(shots.map(s => s.index), Array.from({ length: 615 }, (_, i) => i));
  assert.equal(new Set(shots.flatMap(s => [s.original, s.web])).size, 1230);
  assert.deepEqual([shots[0].case_index, shots[0].frame_index, shots[0].label], [0, 0, 'intro']);
  assert.deepEqual([shots[614].case_index, shots[614].frame_index, shots[614].label], [8, 36, 'released-5']);
});

test('lock all-shots default selection and filenames are the original representatives', () => {
  const h = helpers(), p = plans[0], f = fixture(h, p, false);
  f.rows[4].state_equal = false; f.rows[6].different_pixels = 1;
  f.rows[2].native_repeat_in_render = true; f.rows[3].native_repeat_in_render = true;
  assert.deepEqual(plain(h.lockRepeatShotIndices(f.rows)), [4, 6, 3, 131]);
  const shots = plain(h.lockRepeatShotDescriptors(directory, p, f.rows));
  assert.equal(shots[0].original, resolve(directory, '4-touch-up-50-hold-3-native.png'));
  assert.equal(shots[0].web, resolve(directory, '4-touch-up-50-hold-3-web.png'));
  assert.equal(shots.at(-1).label, 'released-5');
  const clean = fixture(h, p, false), coverage = h.lockRepeatCaptureCoverage(p, clean.rows, clean.screenshots);
  assert.equal(coverage.complete, true); assert.equal(coverage.screenshot_pairs, 1); assert.equal(coverage.all_raw_frames_exported, false);
});

test('lock all-shots fixed recipes, option type and frame labels fail closed', () => {
  const h = helpers(), f = fixture(h, plans[0]);
  for (const p of [{ ...plans[0], name: 'new-plan' }, { ...plans[0], frames: 124 }, { ...plans[0], extra: true }])
    assert.throws(() => h.lockRepeatCaptureLayout(p));
  assert.throws(() => h.lockRepeatShotIndices(f.rows, 1)); assert.throws(() => h.lockRepeatShotIndices([]));
  assert.throws(() => h.lockRepeatShotIndices(Array.from({ length: 310 }, () => ({}))));
  assert.throws(() => h.lockRepeatShotDescriptors(directory, plans[0], f.rows.slice(1), true));
  f.rows[0].label = 'not-intro'; assert.throws(() => h.lockRepeatShotDescriptors(directory, plans[0], f.rows, true));
});

test('lock all-shots complete coverage is not inferred from partial or forged metadata', () => {
  const h = helpers();
  for (const p of plans) { const f = fixture(h, p), c = plain(h.lockRepeatCaptureCoverage(p, f.rows, f.screenshots, true));
    assert.equal(c.complete, true); assert.equal(c.all_raw_frames_exported, true); assert.equal(c.png_bytes, f.rows.length * 900); }
  const bad = mutate => { const f = fixture(h, plans[1]); mutate(f); const c = h.lockRepeatCaptureCoverage(plans[1], f.rows, f.screenshots, true);
    assert.equal(c.complete, false); assert.equal(c.all_raw_frames_exported, false); };
  bad(f => f.rows.pop()); bad(f => f.screenshots.pop()); bad(f => { f.rows[0].index = 0; });
  bad(f => { f.rows[2].label = 'intro'; }); bad(f => { f.rows[2].frame_index = 1; });
  bad(f => { f.screenshots[2] = f.screenshots[1]; }); bad(f => { f.screenshots[0].index = 0; });
  bad(f => { f.screenshots[0].frame_index = 1; }); bad(f => { f.screenshots[0].case_index = 0; });
  bad(f => { f.screenshots[0].label = 'confirm'; }); bad(f => { f.screenshots[0].case_name = plans[0].name; });
  bad(f => { f.screenshots[0].id = 6; }); bad(f => { f.screenshots[0].original_sha256 = 'invalid'; });
  bad(f => { f.screenshots[0].web = f.screenshots[1].web; }); bad(f => { f.screenshots[0].original_bytes = 0; });
  bad(f => { f.screenshots[0].web_bytes = 8 * 1024 * 1024 + 1; });
});

test('lock all-shots fake writer emits all 1230 distinct files with actual hashes and wx', () => {
  const files = new Map(), writes = [], api = { fake: true };
  const h = helpers({
    saveNativeFrame(actualApi, observation, path) { assert.equal(actualApi, api); assert.equal(files.has(path), false);
      files.set(path, Buffer.from(`not-PNG-native:${observation.frame}`)); writes.push(path); },
    writeFileSync(path, bytes, options) { assert.deepEqual(plain(options), { flag: 'wx' }); assert.equal(files.has(path), false);
      files.set(path, bytes); writes.push(path); },
    readFileSync(path) { assert.ok(files.has(path)); return files.get(path); },
  });
  for (const p of plans) for (const s of fixture(h, p).screenshots) {
    const web = Buffer.from(`not-PNG-web:${s.label}`), actual = h.saveLockRepeatShot(s, api, { frame: s.label }, web);
    assert.equal(actual.original_sha256, sha(files.get(actual.original))); assert.equal(actual.web_sha256, sha(web));
    assert.equal(actual.original_bytes, files.get(actual.original).length); assert.equal(actual.web_bytes, web.length);
  }
  assert.equal(files.size, 1230); assert.equal(writes.length, 1230);
});

test('lock all-shots writer keeps partial write failures and rejects mismatched labels', () => {
  const h = helpers(), shot = fixture(h, plans[0]).screenshots[0];
  assert.throws(() => h.saveLockRepeatShot(shot, {}, { frame: 'confirm' }, Buffer.from('fake')));
  assert.throws(() => h.saveLockRepeatShot(shot, {}, { frame: shot.label }, Buffer.alloc(0)));
  let nativeWrites = 0; const failing = helpers({ saveNativeFrame() { nativeWrites++; }, writeFileSync() { throw new Error('synthetic wx failure'); } });
  assert.throws(() => failing.saveLockRepeatShot(shot, {}, { frame: shot.label }, Buffer.from('fake')), /synthetic wx failure/);
  assert.equal(nativeWrites, 1, 'prior original write remains observable; no retry or overwrite');
});

test('lock all-shots budget distinguishes decoded fit from unproven compressed raw fit', () => {
  const h = helpers(), b = plain(h.lockRepeatEvidenceBudget(615, 615, 615 * 900, Array(9).fill(1000)));
  assert.equal(b.files, 1239); assert.equal(b.pairs, 615); assert.equal(b.decoded_png_bytes, 472320000);
  assert.equal(b.decoded_native_rgb565_bytes, 118080000); assert.equal(b.within_limits, true);
  assert.equal(h.lockRepeatEvidenceBudget(615, 615, 512 * 1024 * 1024, [1]).within_limits, false);
  assert.equal(h.lockRepeatEvidenceBudget(615, 615, 1, [128 * 1024 * 1024 + 1]).within_limits, false);
  assert.equal(h.lockRepeatEvidenceBudget(615, 615, 1230 * 384600, Array(9).fill(18 * 1024 * 1024)).within_limits, false,
    'worst-case poorly compressed PNG plus native JSON is not claimed to fit 512MiB');
  for (const args of [[616, 615, 0, []], [615, 616, 0, []], [615, 615, -1, []], [615, 615, 0, Array(10).fill(0)]])
    assert.throws(() => h.lockRepeatEvidenceBudget(...args));
});

test('lock all-shots source preserves the 3-worker native pool and old input/render loop', () => {
  const run = functions.get('runLockRepeatCpuAudit'), body = source.slice(run.range[0], run.range[1]);
  assert.match(body, /allShots = false/); assert.match(body, /assert\.equal\(typeof allShots, 'boolean'\)/);
  assert.match(body, /runAuditPool\(plans, 3,/); assert.match(body, /verifyLockNative\(value\.native, lockRepeatCpuCommands\(plan\)/);
  assert.match(body, /all_shots: allShots/); assert.match(body, /!sealed \|\| !captureComplete \|\| failures\.length/);
  assert.match(body, /all\.length === 615/); assert.match(body, /budget\.within_limits/); assert.match(body, /pngUnchanged/);
  assert.match(body, /status does not assert exported RGBA or Android presentation equality/);
  const compare = functions.get('compareLock'), c = source.slice(compare.range[0], compare.range[1]);
  // Settled-intro cadence invariant (AST over the executed top-level
  // statements of compareLock's try block; comments and nested helper
  // declarations cannot satisfy or break it): the gameFrame===1,
  // popup===0 and pending()===1 asserts immediately precede the sole
  // capture('intro'), no executable h.advanceFrame(...) statement or
  // frame() invocation runs before it (the frame helper declaration
  // itself is a VariableDeclaration and is never counted as a tick),
  // and the confirmation click / confirm frame / key-up follow in order.
  const isMemberCall = (node, objectName, property) => node?.type === 'CallExpression'
    && node.callee?.type === 'MemberExpression' && !node.callee.computed
    && node.callee.object?.type === 'Identifier' && node.callee.object.name === objectName
    && node.callee.property?.type === 'Identifier' && node.callee.property.name === property;
  const assertSettledIntroCadence = (fn, label) => {
    const tryStatement = fn.body.body.find(n => n.type === 'TryStatement');
    assert.ok(tryStatement, `${label}: compareLock try block required`);
    const statements = tryStatement.block.body;
    const isIntroCapture = n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression'
      && n.expression.callee?.type === 'Identifier' && n.expression.callee.name === 'capture'
      && n.expression.arguments[0]?.type === 'Literal' && n.expression.arguments[0].value === 'intro';
    assert.equal(statements.filter(isIntroCapture).length, 1, `${label}: exactly one intro capture required`);
    const captureIndex = statements.findIndex(isIntroCapture);
    assert.ok(captureIndex >= 3, `${label}: settled intro guards must precede the intro capture`);
    for (const [i, statement] of statements.slice(0, captureIndex).entries()) {
      if (statement.type !== 'ExpressionStatement') continue;
      const expr = statement.expression;
      if (expr.type !== 'CallExpression') continue;
      assert.ok(!isMemberCall(expr, 'h', 'advanceFrame'),
        `${label}: extra h.advanceFrame tick before intro capture (try statement ${i})`);
      assert.ok(!(expr.callee?.type === 'Identifier' && expr.callee.name === 'frame'),
        `${label}: frame() helper invoked before intro capture (try statement ${i})`);
    }
    const isGuard = (statement, check) => statement?.type === 'ExpressionStatement'
      && isMemberCall(statement.expression, 'assert', 'equal') && check(statement.expression.arguments);
    const literal = (node, value) => node?.type === 'Literal' && node.value === value;
    assert.ok(isGuard(statements[captureIndex - 3], args => literal(args[1], 1)
      && args[0]?.type === 'MemberExpression' && args[0].property?.name === 'gameFrame'
      && args[0].object?.type === 'MemberExpression' && args[0].object.object?.name === 'h'
      && args[0].object.property?.name === 'ctx'),
      `${label}: gameFrame===1 assert must immediately precede the intro guards`);
    assert.ok(isGuard(statements[captureIndex - 2], args => literal(args[1], 0)
      && args[0]?.type === 'MemberExpression' && args[0].property?.name === 'popup'
      && args[0].object?.type === 'CallExpression'
      && args[0].object.callee?.type === 'MemberExpression' && args[0].object.callee.property?.name === 'snapshot'),
      `${label}: popup===0 assert must immediately precede the intro capture guards`);
    assert.ok(isGuard(statements[captureIndex - 1], args => isMemberCall(args[0], 'h', 'pending') && literal(args[1], 1)),
      `${label}: pending()===1 assert must immediately precede the intro capture`);
    assert.ok(statements.slice(0, captureIndex).some(n => n.type === 'VariableDeclaration'
      && n.declarations.some(d => d.id?.name === 'frame' && d.init?.type === 'ArrowFunctionExpression')),
      `${label}: frame helper declaration required before intro (declaration is not a tick)`);
    return { statements, captureIndex };
  };
  const { statements, captureIndex } = assertSettledIntroCadence(compare, 'lock compareLock');
  const callStatement = index => statements[captureIndex + index]?.expression;
  assert.ok(isMemberCall(callStatement(1), 'h', 'click')
    && callStatement(1).arguments[0]?.type === 'Literal' && callStatement(1).arguments[0].value === '확인',
    'confirmation click must follow the intro capture');
  assert.ok(callStatement(2)?.callee?.type === 'Identifier' && callStatement(2).callee.name === 'frame'
    && callStatement(2).arguments[0]?.type === 'Literal' && callStatement(2).arguments[0].value === 'confirm',
    'exact confirm frame must follow the confirmation click');
  assert.ok(callStatement(3)?.callee?.type === 'Identifier' && callStatement(3).callee.name === 'key'
    && callStatement(3).arguments[0]?.type === 'Literal' && callStatement(3).arguments[0].value === 53
    && callStatement(3).arguments[1]?.type === 'Literal' && callStatement(3).arguments[1].value === 'keyup',
    'key-up must follow the confirm frame');
  // Negative proof on an in-memory synthetic copy only: injecting the
  // bad extra tick before the intro capture must trip the same guard.
  const syntheticSource = c.replace("capture('intro')", "h.advanceFrame(0); capture('intro')");
  assert.equal(syntheticSource.split("h.advanceFrame(0); capture('intro')").length, 2, 'synthetic extra tick injected exactly once');
  const syntheticFn = parse(syntheticSource, { ecmaVersion: 'latest', sourceType: 'module', range: true }).body[0];
  assert.throws(() => assertSettledIntroCadence(syntheticFn, 'synthetic lock compareLock'),
    /extra h\.advanceFrame tick before intro capture/);
  assert.match(c, /for \(let i = 1; i <= plan\.frames; i\+\+\) frame\(`hold-\$\{i\}`\)/);
  assert.match(c, /for \(let i = 1; i <= 5; i\+\+\) frame\(`released-\$\{i\}`\)/);
  assert.match(c, /assert\.equal\(h\.resolves\.length, 0\)/);
});
