import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync, deflateSync } from 'node:zlib';
import { parse } from 'acorn';
import { verifyNormalEarnedId0Evidence, verifySavedNormalEarnedId0MiniInputs,
  decodeEarnedWebArtifact, decodeEarnedPng, EARNED_WEB_ARTIFACT_LIMITS } from '../tools/rop-audit/rop1-normal-earned-id0-evidence.mjs';
import { createEvidenceBudget, digest } from '../tools/rop-audit/rop1-parity-evidence.mjs';

const source = { fixture: 'NO_GAME_EXECUTION' };
const nativeMini0 = JSON.parse(readFileSync(new URL('./fixtures/rop1-native-mini0-input.json', import.meta.url)));
function savedMiniRoute() {
  // Stored-shape fixture only. No app, mini controller, route driver,
  // renderer, original CPU, or actual input execution is used here.
  const tuples = { 53: ['5', 'Digit5'], 50: ['ArrowUp', 'ArrowUp'], 52: ['ArrowLeft', 'ArrowLeft'],
    54: ['ArrowRight', 'ArrowRight'], 56: ['ArrowDown', 'ArrowDown'], '-16': ['Escape', 'Escape'] };
  const route = { mini: [], inputs: [], summary: { mini_inputs_observed: 103 } };
  let snapshot = { selected: 0, counters: [0, 0, 0, 0, 0, 0], popup: 0, result: null };
  const clone = value => JSON.parse(JSON.stringify(value));
  for (const op of nativeMini0.ops) {
    const before = { session_id: 1, clock_ms: 100000 + op.index * 55, pulse: op.index, input_pairs: op.index,
      mini: { id: 0, snapshot: clone(snapshot) } };
    snapshot = { selected: op.selected, counters: [...op.counters], popup: op.popup,
      result: op.result_outcome === null ? null : { outcome: op.result_outcome } };
    const after = { session_id: 1, clock_ms: before.clock_ms + 55, pulse: before.pulse + 1, input_pairs: before.input_pairs + 1,
      mini: op.index === 102 ? null : { id: 0, snapshot: clone(snapshot) } };
    route.mini.push({ index: op.index, expected: { native_stimulus: { key: op.key, frames: op.frames } }, before, after });
    route.inputs.push({ status: 'DELIVERED_ONCE', before, after,
      stimulus: { key: tuples[op.key][0], code: tuples[op.key][1], hold_pulses: op.frames } });
  }
  return route;
}

test('saved native103 exact tape/state/actual receipt verification grants no native-frame or pixel credit', () => {
  assert.deepEqual(verifySavedNormalEarnedId0MiniInputs(savedMiniRoute()), {
    input_pairs: 103, held_frames: 103,
    native_ops_sha256: 'd607f8ef4672fd1bcee8ecee5dc4235e4f288e911233a09e9e303c11c7d7c73f',
    qualification: 'SAVED_LITERAL_INPUT_AND_RULE_STATE_CHECK_NOT_NATIVE_FRAME_OR_PIXEL_PARITY',
  });
});

for (const [name, mutate] of [
  ['old97 rows and summary', r => { r.mini.length = 97; r.inputs.length = 97; r.summary.mini_inputs_observed = 97; }],
  ['old97 rows with forged103 summary', r => { r.mini.length = 97; r.inputs.length = 97; }],
  ['103 rows with old97 summary', r => { r.summary.mini_inputs_observed = 97; }],
  ['omitted actual no-op receipt', r => { r.inputs.splice(3, 1); }],
  ['changed original clamped key', r => { r.mini[1].expected.native_stimulus.key = 52; }],
  ['forged expected key with changed actual key', r => {
    r.mini[1].expected.native_stimulus.key = 54; r.inputs[1].stimulus = { key: 'ArrowRight', code: 'ArrowRight', hold_pulses: 1 }; }],
  ['actual CLR key changed but expected is intact', r => { r.inputs[3].stimulus = { key: '5', code: 'Digit5', hold_pulses: 1 }; }],
  ['actual held frame count changed', r => { r.inputs[0].stimulus.hold_pulses = 2; }],
  ['input receipt not delivered', r => { r.inputs[0].status = 'ATTEMPTED'; }],
  ['reordered row index', r => { r.mini[2].index = 1; }],
  ['duplicate actual clamped input', r => { r.inputs[2] = r.inputs[1]; }],
  ['capped hit increments16', r => { r.mini[19].after.mini.snapshot.counters[0] = 16; }],
  ['active CLR changes selection', r => { r.mini[3].after.mini.snapshot.selected = 1; }],
  ['artificial clock padding', r => { r.mini[4].after.clock_ms += 55; }],
  ['early retirement before success ACK', r => { r.mini[101].after.mini = null; }],
  ['separate forged before receipt', r => {
    r.inputs[1].before = JSON.parse(JSON.stringify(r.inputs[1].before)); r.inputs[1].before.pulse++; }],
]) test('saved native103 mini rejects ' + name, () => {
  const route = savedMiniRoute(); mutate(route); assert.throws(() => verifySavedNormalEarnedId0MiniInputs(route));
});

test('saved native103 input metadata accessor is rejected without evaluation', () => {
  const route = savedMiniRoute(); let reads = 0;
  Object.defineProperty(route.mini[0].expected.native_stimulus, 'key', {
    enumerable: true, get() { reads++; throw new Error('must not evaluate'); } });
  assert.throws(() => verifySavedNormalEarnedId0MiniInputs(route)); assert.equal(reads, 0);
});

const result = () => ({ schema_version: 1, pack: 1, audit_kind: 'actual-module-web-earned-id0-diagnostic',
  status: 'NORMAL_EARNED_DIAGNOSTIC_RECORDED', full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0,
  accepted_scoped_result: false, diagnostic_observed: true, source_before: source, source_after: source, source_sealed: true,
  failures: [], web_artifact: null, canvas_runtime_before: null, canvas_runtime_after: null, summary: null, raf_summary: null, not_checked: [] });
const options = { source, manifestPins: [{ path: 'synthetic-never-read', bytes: 1, sha256: '0'.repeat(64) }] };
const verify = (r, opts = options) => verifyNormalEarnedId0Evidence(r, 'SYNTHETIC_NO_FILES_OR_GAME', createEvidenceBudget(), opts);
function compressedFixture(raw = Buffer.from(JSON.stringify({ fixture: 'NO_GAME_EXECUTION', source: 'exact\r\nraw source', list: [null, 0, false, '한글'] }) + '\n')) {
  const bytes = gzipSync(raw);
  return { bytes, raw, pin: { path: 'synthetic/web.json.gz', bytes: bytes.length, sha256: digest(bytes), encoding: 'gzip',
    serialization: EARNED_WEB_ARTIFACT_LIMITS.serialization, uncompressed_bytes: raw.length, uncompressed_sha256: digest(raw) } };
}

test('unrelated kinds receive no credit and do not read evidence', () => {
  assert.deepEqual(verify({ audit_kind: 'other' }), { applicable: false, diagnostic_observed: false, accepted_scoped_result: false, game_pixel_credit: 0 });
});
for (const [index, bad] of [null, undefined, [], 'string', 1, Object.create(null)].entries()) {
  test('malformed API record: ' + index, () => assert.throws(() => verify(bad)));
}
test('audit kind accessor is never evaluated', () => {
  let evaluated = false; const r = {}; Object.defineProperty(r, 'audit_kind', { enumerable: true, get() { evaluated = true; return 'other'; } });
  assert.throws(() => verify(r)); assert.equal(evaluated, false);
});
for (const [field, value] of [['schema_version', 2], ['pack', 2], ['status', 'INCOMPLETE'], ['full_pack_parity', 'PASS'],
  ['accepted_scoped_result', true], ['game_pixel_credit', 1], ['diagnostic_observed', false], ['source_sealed', false],
  ['failures', [{ phase: 'failed-host', error: 'retained' }]], ['source_after', { fixture: 'DRIFT' }]]) {
  test('reject false approval/failed host/source drift: ' + field, () => { const r = result(); r[field] = value; assert.throws(() => verify(r)); });
}
test('required header accessor is never evaluated', () => {
  let evaluated = false; const r = result(); Object.defineProperty(r, 'status', { enumerable: true, get() { evaluated = true; return 'NORMAL_EARNED_DIAGNOSTIC_RECORDED'; } });
  assert.throws(() => verify(r)); assert.equal(evaluated, false);
});
for (const opts of [{}, { source }, { source, manifestPins: [] }, { source: null, manifestPins: options.manifestPins },
  { source: { fixture: 'DRIFT' }, manifestPins: options.manifestPins }, { ...options, skip: true }]) {
  test('mandatory source/pins and exact options: ' + JSON.stringify(opts), () => assert.throws(() => verify(result(), opts)));
}
test('missing durable web pin cannot yield diagnostic credit', () => assert.throws(() => verify(result()), /Plain saved object/));
for (const patch of [{ bytes: 0 }, { sha256: 'BAD' }, { path: 1 }, { path: 'synthetic/web.json' },
  { bytes: 128 * 1024 * 1024 + 1 }, { uncompressed_bytes: 512 * 1024 * 1024 + 1 }, { encoding: 'plain' }]) {
  const pin = { ...compressedFixture().pin, ...patch };
  test('malformed durable pin is rejected before filesystem read: ' + JSON.stringify(pin), () => { const r = result(); r.web_artifact = pin; assert.throws(() => verify(r)); });
}

test('earned gzip preserves every JSON value and exact embedded source with two independent pins', () => {
  const { bytes, raw, pin } = compressedFixture(), decoded = decodeEarnedWebArtifact(bytes, pin);
  assert.deepEqual(decoded.web, JSON.parse(raw.toString('utf8')));
  assert.deepEqual(decoded.receipt, { encoding: 'gzip', serialization: EARNED_WEB_ARTIFACT_LIMITS.serialization,
    compressed_bytes: bytes.length, compressed_sha256: digest(bytes), uncompressed_bytes: raw.length,
    uncompressed_sha256: digest(raw), max_compressed_bytes: 128 * 1024 * 1024, max_uncompressed_bytes: 512 * 1024 * 1024 });
});
for (const [field, value] of [['bytes', 1], ['sha256', '0'.repeat(64)], ['uncompressed_bytes', 1],
  ['uncompressed_sha256', '0'.repeat(64)], ['serialization', 'FIELDS_OMITTED']]) {
  test('earned compressed/raw pin mismatch: ' + field, () => {
    const f = compressedFixture(); assert.throws(() => decodeEarnedWebArtifact(f.bytes, { ...f.pin, [field]: value }));
  });
}
test('earned gzip accessor metadata is not evaluated', () => {
  const f = compressedFixture(); let evaluated = false;
  Object.defineProperty(f.pin, 'uncompressed_bytes', { enumerable: true, get() { evaluated = true; return 1; } });
  assert.throws(() => decodeEarnedWebArtifact(f.bytes, f.pin)); assert.equal(evaluated, false);
});
test('truncated gzip cannot be accepted with an updated compressed pin', () => {
  const f = compressedFixture(), bytes = f.bytes.subarray(0, f.bytes.length - 3);
  assert.throws(() => decodeEarnedWebArtifact(bytes, { ...f.pin, bytes: bytes.length, sha256: digest(bytes) }));
});
for (const [name, raw] of [['invalid UTF-8', Buffer.from([0xff, 0x0a])], ['invalid JSON', Buffer.from('not-json\n')],
  ['missing serializer newline', Buffer.from('{}')]]) {
  test('earned compressed ' + name + ' is rejected after correct raw hash', () => {
    const f = compressedFixture(raw); assert.throws(() => decodeEarnedWebArtifact(f.bytes, f.pin));
  });
}

function crc32(bytes) { let value = 0xffffffff; for (const byte of bytes) {
  value ^= byte; for (let i = 0; i < 8; i++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
} return (value ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length, 0); out.write(type, 4, 'ascii');
  data.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, out.length - 4)), out.length - 4); return out;
}
function syntheticPng() {
  const rgba = Buffer.alloc(240 * 400 * 4); for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  const raw = Buffer.alloc(400 * (240 * 4 + 1)); for (let y = 0; y < 400; y++) rgba.copy(raw, y * 961 + 1, y * 960, (y + 1) * 960);
  const header = Buffer.alloc(13); header.writeUInt32BE(240, 0); header.writeUInt32BE(400, 4); header[8] = 8; header[9] = 6;
  return { bytes: Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]), rgba };
}
test('earned streaming decodes each admitted frame and returns metadata without retaining RGBA or touching legacy decode budgets', () => {
  const f = syntheticPng(), budget = createEvidenceBudget();
  for (let i = 0; i < 3; i++) {
    const decoded = decodeEarnedPng(f.bytes);
    assert.deepEqual(decoded, { width: 240, height: 400, rgba_sha256: digest(f.rgba), rgb565_sha256: digest(Buffer.alloc(192000)) });
    assert.equal(Object.values(decoded).some(Buffer.isBuffer), false);
  }
  assert.equal(budget.decoded.size, 0); assert.equal(budget.decoded_bytes, 0); assert.equal(budget.decode_cache_hits, 0);
});
test('earned streaming rejects an oversized frame before inflate and any corrupt PNG', () => {
  const f = syntheticPng(), oversized = Buffer.from(f.bytes); oversized.writeUInt32BE(241, 16);
  assert.throws(() => decodeEarnedPng(oversized), /fixed PNG dimensions/);
  const corrupt = Buffer.from(f.bytes); corrupt[corrupt.length - 1] ^= 1;
  assert.throws(() => decodeEarnedPng(corrupt), /PNG CRC/);
  assert.throws(() => decodeEarnedPng(f.bytes.subarray(0, 20)));
});
test('expired cumulative budget cannot read a file', () => {
  const b = createEvidenceBudget(); b.started -= b.limits.wall_ms + 1;
  assert.throws(() => verifyNormalEarnedId0Evidence(result(), 'NO_FILES', b, options), /time budget/);
});
test('fixed saved verifier source has only static metadata/decode imports and no game execution', () => {
  const bytes = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-evidence.mjs', import.meta.url));
  const text = bytes.toString('utf8'), ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
  assert.deepEqual(ast.body.filter(n => n.type === 'ImportDeclaration').map(n => n.source.value),
    ['node:assert/strict', 'node:fs', 'node:path', 'node:zlib', './rop1-parity-evidence.mjs', './rop1-normal-boot-evidence.mjs', './rop1-normal-raf-evidence.mjs']);
  function walk(n) { if (!n || typeof n !== 'object') return;
    assert.equal(n.type === 'ImportExpression', false, 'No dynamic product import');
    if (n.type === 'NewExpression') assert.ok(['Map', 'Set'].includes(n.callee.name), 'No CPU/game/Canvas/realm construction');
    for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v);
  }
  walk(ast);
  assert.match(text, /max_pulses: 18000/); assert.match(text, /earned_102_semantic_walkthrough: 'NOT_INDEPENDENTLY_REDERIVED'/);
  assert.match(text, /SAVED_WEB_EARNED_ID0_DIAGNOSTIC_VERIFIED/);
  assert.match(text, /maxOutputLength: EARNED_WEB_ARTIFACT_LIMITS\.uncompressed_bytes/);
  assert.match(text, /png_streaming: pictures\.streaming/);
  assert.equal(/b\.decoded\.set|b\.decoded_bytes\s*[+]?=/.test(text), false, 'No legacy cache admission or silent reset');
  assert.equal(/writeFile|mkdir|execFile|spawn\(|createRaster|NativePack1|runNormalEarnedId0Route\(/.test(text), false);
});
test('earned worker retains full compact JSON and stores compressed evidence before checking host success', () => {
  const text = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-audit.mjs', import.meta.url), 'utf8');
  assert.match(text, /Buffer\.from\(JSON\.stringify\(web\) \+ '\\n'\)/);
  assert.match(text, /gzipSync\(raw, \{ level: 6 \}\)/);
  assert.match(text, /durableEarnedWebArtifact\(resolve\(directory, 'web\.json\.gz'\), web\)/);
  assert.match(text, /\.\.\.web\.summary, earned_route: \{ status: web\.earned_route\.status, summary: web\.earned_route\.summary \}/);
  assert.ok(text.indexOf('result.web_artifact = durableEarnedWebArtifact') < text.indexOf("assert.equal(web.status, 'WEB_NORMAL_EARNED_ID0_OBSERVED'"));
});
