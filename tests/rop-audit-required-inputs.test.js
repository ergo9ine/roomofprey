// Owned temporary fixtures only. No game, VM, Canvas, native or original record generation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, ftruncateSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse } from 'acorn';
import { requiredInputPlan, preflightRequiredInputs } from '../tools/rop-audit/rop1-required-inputs.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const FOUR = ['pixel-mini-actions', 'pixel-mini-idle', 'mini-invalid4', 'mini-invalid5'];
const RECORDS = '.analysis/rop1/analysis/records';
function fixture(t) {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'rop-required-inputs-synthetic-'))), root = join(temp, 'checkout'); mkdirSync(root);
  t.after(() => {
    assert.ok(temp.startsWith(realpathSync(tmpdir()) + sep)); assert.ok(temp.split(sep).at(-1).startsWith('rop-required-inputs-synthetic-'));
    assert.equal(lstatSync(temp).isSymbolicLink(), false); rmSync(temp, { recursive: true });
  });
  const plan = requiredInputPlan('mini-invalid4'), content = new Map();
  function write(name, bytes) { const path = resolve(root, name); mkdirSync(dirname(path), { recursive: true });
    const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes); writeFileSync(path, buffer); content.set(name, Buffer.from(buffer)); }
  for (const name of plan.fixed_files) write(name, name.endsWith('.json') ? '{}' : '// synthetic inert source\n');
  const maps = plan.record_expansion.expected_map_ids.map(id => ({ id, path: 'mf/_FILE_M_' + String(id).padStart(2, '0') }));
  const manifest = { records: maps.map(map => { const name = RECORDS + '/' + map.path.replace('/', '_') + '.bin';
    const bytes = Buffer.from('SYNTHETIC_RECORD_NOT_ORIGINAL_' + map.id); write(name, bytes); return { name: map.path, sha256: sha(bytes) }; }) };
  write('public/assets/maps.json', JSON.stringify({ maps })); write('public/assets/manifest.json', JSON.stringify(manifest));
  return { root, temp, plan, maps, manifest, content, write, path: name => resolve(root, name) };
}
function rejected(call) { try { call(); assert.fail('Expected fail-closed preflight'); }
  catch (error) { assert.equal(error.code, 'ROP1_REQUIRED_INPUTS_UNAVAILABLE');
    assert.equal(error.diagnostic.status, 'REQUIRED_INPUTS_REJECTED'); assert.ok(error.diagnostic.failures.length > 0); return error.diagnostic; } }

test('import allows only exact Node tool-module loading and plan traps all input acquisition', () => {
  const url = new URL('../tools/rop-audit/rop1-required-inputs.mjs', import.meta.url).href;
  const code = `import assert from 'node:assert/strict';import fs from 'node:fs';import {syncBuiltinESMExports} from 'node:module';import {fileURLToPath} from 'node:url';import {resolve} from 'node:path';
    const allowed=new Set(['rop1-required-inputs.mjs','rop1-parity-catalog.mjs','rop1-recheck-batch.mjs','rop1-behavior-pixel-batch.mjs'].map(name=>fileURLToPath(new URL(name,${JSON.stringify(url)}))));
    const keys=['lstatSync','openSync','readFileSync','realpathSync'];for(const k of keys){const original=fs[k];fs[k]=(...args)=>{
      const path=args[0] instanceof URL?fileURLToPath(args[0]):resolve(Buffer.isBuffer(args[0])?args[0].toString('utf8'):args[0]);
      const stack=String(new Error().stack);if(!(stack.includes('node:internal/modules/esm/resolve:')||stack.includes('node:internal/modules/esm/load:'))||!allowed.has(path))throw Error('FS_ACQUIRED:'+k);return original(...args);};}syncBuiltinESMExports();
    const m=await import(${JSON.stringify(url)});for(const k of keys)fs[k]=()=>{throw Error('FS_ACQUIRED:'+k);};syncBuiltinESMExports();
    const plan=m.requiredInputPlan('mini-invalid4');assert.equal(plan.applicable_jobs[0],'mini-invalid4');
    const outside=m.preflightRequiredInputs('missing-checkout','normal-web-boot');assert.equal(outside.status,'NOT_APPLICABLE');process.stdout.write('INERT');`;
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', windowsHide: true }), 'INERT');
});

test('only the four exact catalog selections bind the one fixed mini-action worker', () => {
  for (const name of FOUR) { const plan = requiredInputPlan(name); assert.deepEqual(plan.applicable_jobs, [name]);
    assert.equal(plan.worker, 'rop1-mini-action-pixel-audit.mjs'); assert.equal(plan.fixed_files.length, 51);
    assert.equal(plan.record_expansion.expected_map_ids.length, 71); }
  const all = requiredInputPlan(); assert.deepEqual(all.applicable_jobs, FOUR);
  assert.ok(all.not_applicable_jobs.includes('normal-first-room')); assert.equal(requiredInputPlan('normal-web-boot').worker, null);
});

for (const [name, selection] of [
  ['unknown name', 'not-registered'], ['worker filename', 'rop1-mini-action-pixel-audit.mjs'], ['absolute worker', 'C:/arbitrary/worker.mjs'],
  ['parent worker', '../rop1-mini-action-pixel-audit.mjs'], ['forged job object', [{ name: 'mini-invalid4', tool: 'arbitrary.mjs' }]],
  ['duplicate name', ['mini-invalid4', 'mini-invalid4']], ['boxed name', new String('mini-invalid4')],
]) test('plan rejects ' + name + ' before any filesystem access', () => {
  assert.throws(() => requiredInputPlan(selection)); assert.throws(() => preflightRequiredInputs('missing-checkout', selection));
});

test('plan snapshots cannot mutate private file/map requirements', () => {
  const plan = requiredInputPlan('mini-invalid4'); plan.fixed_files.length = 0; plan.record_expansion.expected_map_ids.pop();
  plan.applicable_jobs.push('normal-first-room'); const fresh = requiredInputPlan('mini-invalid4');
  assert.equal(fresh.fixed_files.length, 51); assert.equal(fresh.record_expansion.expected_map_ids.length, 71);
  assert.deepEqual(fresh.applicable_jobs, ['mini-invalid4']);
});

test('direct source loader imports and fixture reads are covered without executing their bodies', () => {
  const fixed = new Set(requiredInputPlan('mini-invalid4').fixed_files);
  for (const [file, name] of [
    ['rop1-dialogue-choice-fast-audit.mjs', 'loadDialogueChoiceModules'], ['rop1-room-effects-fast-audit.mjs', 'loadRoomModules'],
    ['rop1-mini-exit-fast-audit.mjs', 'loadMiniExitModules'], ['rop1-mini-exit-fast-audit.mjs', 'createMiniExitDomFactory'],
  ]) {
    const ast = parse(readFileSync(new URL('../tools/rop-audit/' + file, import.meta.url), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
    const fn = ast.body.find(node => node.type === 'ExportNamedDeclaration' && node.declaration?.id?.name === name)?.declaration;
    assert.ok(fn, 'Known original loader declaration');
    function visit(node) { if (!node || typeof node !== 'object') return;
      if (node.type === 'Literal' && typeof node.value === 'string' && /^(src|tests)\/.+\.js$/.test(node.value))
        assert.ok(fixed.has(node.value), 'Direct loader file omitted: ' + node.value);
      for (const [key, value] of Object.entries(node)) if (!['start', 'end'].includes(key)) {
        if (Array.isArray(value)) for (const item of value) visit(item); else if (value?.type) visit(value);
      }
    }
    visit(fn);
  }
});

test('complete synthetic loader fixture returns exact absolute pins for 51 direct files and 71 derived records', t => {
  const f = fixture(t), result = preflightRequiredInputs(f.root, FOUR); assert.equal(result.status, 'REQUIRED_INPUTS_PRESENT');
  assert.deepEqual(result.applicable_jobs, FOUR); assert.equal(result.record_count, 71); assert.equal(result.pins.length, 122);
  assert.deepEqual(result.failures, []); assert.match(result.scope, /NOT_COMPLETE_WORKER_INVENTORY/);
  for (const pin of result.pins) { assert.ok(isAbsolute(pin.path)); assert.equal(relative(f.root, pin.path).split(sep).join('/'), pin.relative_path);
    const bytes = f.content.get(pin.relative_path); assert.equal(pin.bytes, bytes.length); assert.equal(pin.sha256, sha(bytes)); }
  assert.equal(result.pins.filter(pin => pin.relative_path.startsWith(RECORDS + '/')).length, 71);
  assert.ok(result.not_checked.some(text => text.includes('TOCTOU')));
});

test('unrelated recognized selection is not certified and does not require a checkout', () => {
  const result = preflightRequiredInputs('missing-checkout', ['normal-web-boot', 'normal-first-room']);
  assert.equal(result.status, 'NOT_APPLICABLE'); assert.deepEqual(result.pins, []); assert.equal(result.record_count, 0);
  assert.deepEqual(result.not_applicable_jobs, ['normal-web-boot', 'normal-first-room']);
});

test('missing checkout fails before any launch and retains a root diagnostic', t => {
  const f = fixture(t), result = rejected(() => preflightRequiredInputs(join(f.temp, 'absent'), 'mini-invalid4'));
  assert.deepEqual(result.pins, []); assert.equal(result.failures[0].path, '.');
});

test('missing records directory cannot be silently omitted by a recursive inventory', t => {
  const f = fixture(t); renameSync(f.path(RECORDS), f.path('.analysis/rop1/analysis/records-preserved'));
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.equal(result.record_count, 71); assert.equal(result.failures.filter(row => row.path.startsWith(RECORDS + '/')).length, 71);
  assert.equal(result.pins.filter(row => row.relative_path.startsWith(RECORDS + '/')).length, 0);
});

for (const name of ['public/assets/maps.json', 'public/assets/catalogs.json', 'tests/minigames-view.test.js', 'src/platform/classic/native-hud.js', RECORDS + '/mf__FILE_M_00.bin'])
  test('missing required file rejected: ' + name, t => { const f = fixture(t); renameSync(f.path(name), f.path(name + '.preserved'));
    const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4')); assert.ok(result.failures.some(row => row.path === name)); });

for (const name of ['src/packs/rop1/index.js', 'src/packs/rop1/adapters/boot.js', 'public/assets/font.json', RECORDS + '/mf__FILE_M_00.bin']) test('empty required file rejected: ' + name, t => {
  const f = fixture(t); f.write(name, ''); const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.ok(result.failures.some(row => row.path === name && /nonempty/.test(row.reason)));
});

test('directory substituted for an expected file is rejected', t => {
  const f = fixture(t), name = 'src/packs/rop1/application/vm.js'; renameSync(f.path(name), f.path(name + '.preserved')); mkdirSync(f.path(name));
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4')); assert.ok(result.failures.some(row => row.path === name));
});

test('directory link/junction to complete records is still rejected', t => {
  const f = fixture(t), preserved = f.path('.analysis/rop1/analysis/records-preserved'); renameSync(f.path(RECORDS), preserved);
  symlinkSync(preserved, f.path(RECORDS), process.platform === 'win32' ? 'junction' : 'dir');
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.equal(result.failures.filter(row => /link\/junction/.test(row.reason)).length, 71);
});

test('checkout root link/junction is rejected before reading files', t => {
  const f = fixture(t), alias = join(f.temp, 'linked-checkout'); symlinkSync(f.root, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const result = rejected(() => preflightRequiredInputs(alias, 'mini-invalid4')); assert.deepEqual(result.pins, []);
  assert.match(result.failures[0].reason, /link\/junction/);
});

test('regular input hard links are rejected even with unchanged manifest bytes', t => {
  const f = fixture(t), name = RECORDS + '/mf__FILE_M_00.bin'; linkSync(f.path(name), join(f.temp, 'shared-fixture-record.bin'));
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.ok(result.failures.some(row => row.path === name && /hard link/.test(row.reason)));
});

test('oversized sparse fixture is rejected by metadata before reading its data', t => {
  const f = fixture(t), name = 'src/packs/rop1/index.js', fd = openSync(f.path(name), 'r+');
  try { ftruncateSync(fd, 64 * 1024 * 1024 + 1); } finally { closeSync(fd); }
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.ok(result.failures.some(row => row.path === name && /bounded/.test(row.reason)));
  assert.ok(!result.pins.some(pin => pin.relative_path === name));
});

test('invalid JSON and nonexact UTF8 stop record expansion with diagnostics', t => {
  const f = fixture(t); f.write('public/assets/maps.json', '{'); f.write('public/assets/manifest.json', Buffer.from([0xff]));
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.ok(result.failures.some(row => row.path === 'public/assets/maps.json'));
  assert.ok(result.failures.some(row => row.path === 'public/assets/manifest.json' && /UTF8/.test(row.reason)));
  assert.ok(result.failures.some(row => row.path === RECORDS)); assert.equal(result.record_count, 0);
});

for (const [name, mutate] of [
  ['missing original map', f => f.maps.pop()], ['map order changed', f => f.maps.reverse()],
  ['path traversal', f => f.maps[0].path = '../../outside'], ['absolute path', f => f.maps[0].path = 'D:/outside'],
  ['map path wrong identity', f => f.maps[0].path = 'mf/_FILE_M_99'], ['duplicate manifest match', f => f.manifest.records.push({ ...f.manifest.records[0] })],
  ['missing manifest match', f => f.manifest.records.shift()], ['invalid declared SHA', f => f.manifest.records[0].sha256 = 'bad'],
]) test('saved metadata rejects ' + name + ' before derived record reads', t => {
  const f = fixture(t); mutate(f); f.write('public/assets/maps.json', JSON.stringify({ maps: f.maps })); f.write('public/assets/manifest.json', JSON.stringify(f.manifest));
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.ok(result.failures.some(row => row.path === RECORDS)); assert.equal(result.record_count, 0);
  assert.equal(result.pins.filter(row => row.relative_path.startsWith(RECORDS + '/')).length, 0);
});

test('nonempty but changed record bytes cannot masquerade as the manifest original', t => {
  const f = fixture(t), name = RECORDS + '/mf__FILE_M_00.bin'; f.write(name, 'changed synthetic record');
  const result = rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4'));
  assert.ok(result.failures.some(row => row.path === name && /manifest SHA/.test(row.reason)));
  assert.ok(!result.pins.some(row => row.relative_path === name));
});

test('preflight reads and pins do not mutate or repair fixture inputs', t => {
  const f = fixture(t); const before = [...f.content].map(([name, bytes]) => [name, sha(bytes)]);
  preflightRequiredInputs(f.root, 'mini-invalid4');
  for (const [name, digest] of before) assert.equal(sha(readFileSync(f.path(name))), digest);
  const name = RECORDS + '/mf__FILE_M_00.bin'; renameSync(f.path(name), f.path(name + '.preserved'));
  rejected(() => preflightRequiredInputs(f.root, 'mini-invalid4')); assert.throws(() => lstatSync(f.path(name)), /ENOENT/);
});
