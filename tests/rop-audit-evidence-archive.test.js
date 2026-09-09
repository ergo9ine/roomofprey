import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { EVIDENCE_ARCHIVE_LIMITS, writeEvidenceArchive, writeEvidenceArchiveFromJsonFile,
  iterateEvidenceArchive, readEvidenceArchive } from '../tools/rop-audit/rop1-evidence-archive.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const small = { chunk_bytes: 256, literal_bytes: 64, dictionary_value_bytes: 200, dictionary_cache_bytes: 256 };
function sandbox(t) {
  const directory = mkdtempSync(join(tmpdir(), 'rop-evidence-archive-test-'));
  t.after(() => {
    const target = resolve(directory), parent = resolve(tmpdir());
    assert.ok(target.startsWith(parent + sep) && basename(target).startsWith('rop-evidence-archive-test-'));
    rmSync(target, { recursive: true, force: true });
  });
  return directory;
}
async function restored(directory, pin) {
  const parts = []; for await (const bytes of iterateEvidenceArchive({ directory, expectedManifestSha256: pin })) parts.push(Buffer.from(bytes));
  return Buffer.concat(parts);
}
function manifest(directory) { return JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8')); }
function changeManifest(directory, mutate) { const value = manifest(directory); mutate(value); writeFileSync(join(directory, 'manifest.json'), JSON.stringify(value) + '\n'); }

test('JSON value roundtrip preserves all fields, key order, null, numbers, arrays and repeated selected objects', async t => {
  const base = sandbox(t), directory = join(base, 'archive');
  const snapshot = { map: 17, cursor: [159, 246], empty: null, use: [43, 1, -1] };
  const value = JSON.parse('{"2":2,"1":1,"__proto__":{"safe":true},"marker":["r","fake"],"text":"한글😀\\n\\u0000","rows":[]}');
  value.rows = Array.from({ length: 15 }, (_, index) => ({ index, clock: 100000 + index * 55, snapshot, menu: { open: false }, mini: null, dom: { visible: true } }));
  const expected = Buffer.from(JSON.stringify(value) + '\n'), pin = await writeEvidenceArchive({ directory, value, limits: small });
  assert.equal(pin.source.sha256, sha(expected)); assert.deepEqual(await restored(directory, pin.sha256), expected);
  assert.deepEqual(await readEvidenceArchive({ directory, expectedManifestSha256: pin.sha256 }), value);
  assert.ok(pin.stats.references > manifest(directory).dictionary.length); assert.ok(pin.chunks > 2);
  const selected = await readEvidenceArchive({ directory, selectedTopLevel: ['text', '__proto__'] });
  assert.deepEqual(Object.keys(selected), ['__proto__', 'text']); assert.equal(selected.__proto__.safe, true);
  value.rows[0].snapshot.map = 999; assert.equal((await readEvidenceArchive({ directory })).rows[0].snapshot.map, 17);
});

test('raw gzip input preserves exact bytes across UTF8/escape/container boundaries and numeric spelling', async t => {
  const base = sandbox(t), inputPath = join(base, 'input.gz'), directory = join(base, 'archive');
  const raw = Buffer.from(' { "snapshot" : {"text":"한😀\\\"\\ud800", "number":-0,"big":1e400}, "snapshot2":null, "nested":[1e-3,true,false,null,[]], "tail":"' + '界😀'.repeat(300) + '" }\r\n');
  writeFileSync(inputPath, gzipSync(raw)); const inputPin = sha(readFileSync(inputPath));
  const pin = await writeEvidenceArchiveFromJsonFile({ directory, inputPath, encoding: 'gzip', limits: small });
  assert.equal(pin.source.sha256, sha(raw)); assert.deepEqual(await restored(directory, pin.sha256), raw);
  assert.deepEqual(await readEvidenceArchive({ directory, selectedTopLevel: ['nested'] }), { nested: [0.001, true, false, null, []] });
  assert.equal(sha(readFileSync(inputPath)), inputPin);
});

test('oversized selected subtree streams inline without loss or large dictionary value', async t => {
  const directory = join(sandbox(t), 'archive'), value = { snapshot: { text: 'x'.repeat(2000) }, nulls: [null, null] };
  const pin = await writeEvidenceArchive({ directory, value, limits: small });
  assert.equal(manifest(directory).dictionary.length, 0); assert.equal(pin.source.sha256, sha(await restored(directory))); assert.deepEqual(await readEvidenceArchive({ directory }), value);
});

test('new directory required; limits cannot be raised; non-JSON values fail with retained INCOMPLETE seal', async t => {
  const base = sandbox(t), existing = join(base, 'existing'); mkdirSync(existing);
  await assert.rejects(writeEvidenceArchive({ directory: existing, value: {} }), /must be new/);
  await assert.rejects(writeEvidenceArchive({ directory: join(base, 'raised'), value: {}, limits: { source_bytes: EVIDENCE_ARCHIVE_LIMITS.source_bytes + 1 } }), /only lower/);
  for (const [name, value] of [['nan', NaN], ['undefined', { value: undefined }], ['hook', { toJSON: () => null }], ['cycle', null]]) {
    const directory = join(base, name), candidate = name === 'cycle' ? {} : value; if (name === 'cycle') candidate.self = candidate;
    await assert.rejects(writeEvidenceArchive({ directory, value: candidate })); assert.equal(manifest(directory).status, 'INCOMPLETE'); await assert.rejects(readEvidenceArchive({ directory }), /complete archive/);
  }
});

test('source, encoded, dictionary and materialization caps are enforced without success promotion', async t => {
  const base = sandbox(t);
  for (const [name, limits, value] of [
    ['source', { ...small, source_bytes: 100 }, { text: 'a'.repeat(300) }],
    ['encoded', { ...small, encoded_bytes: 100 }, { text: 'a'.repeat(300) }],
    ['dictionary', { ...small, dictionary_entries: 1 }, { a: { snapshot: { id: 1 } }, b: { snapshot: { id: 2 } } }],
  ]) {
    const directory = join(base, name); await assert.rejects(writeEvidenceArchive({ directory, value, limits })); assert.equal(manifest(directory).status, 'INCOMPLETE');
  }
  const directory = join(base, 'read'); await writeEvidenceArchive({ directory, value: { payload: 'a'.repeat(300) }, limits: small });
  await assert.rejects(readEvidenceArchive({ directory, materializedBytes: 100 }), /materialization size bound/);
  const compressed = join(base, 'compressed'), text = Array.from({ length: 256 }, (_, index) => sha(Buffer.from(String(index)))).join('');
  await assert.rejects(writeEvidenceArchive({ directory: compressed, value: { text }, limits: { ...small, archive_bytes: 2048 } }));
  assert.equal(manifest(compressed).status, 'INCOMPLETE');
});

test('tampered data/dictionary bytes, missing chunks and expected manifest mismatch are rejected', async t => {
  const base = sandbox(t);
  for (const kind of ['data', 'dict', 'missing', 'manifest']) {
    const directory = join(base, kind), pin = await writeEvidenceArchive({ directory, value: { snapshot: { id: 1 }, more: 'z'.repeat(300) }, limits: small });
    const m = manifest(directory);
    if (kind === 'manifest') changeManifest(directory, value => { value.stats.references++; });
    else {
      const file = join(directory, (kind === 'dict' ? m.dictionary_chunks : m.data_chunks)[0].file);
      if (kind === 'missing') rmSync(file); else { const bytes = readFileSync(file); bytes[10] ^= 1; writeFileSync(file, bytes); }
    }
    await assert.rejects(restored(directory, kind === 'manifest' ? pin.sha256 : undefined));
  }
});

test('malicious paths, offsets, hash references, elevated bounds and top-level index cannot evade validation', async t => {
  const base = sandbox(t);
  const mutations = [
    m => { m.data_chunks[0].file = '../outside.gz'; },
    m => { m.dictionary[0].offset++; },
    m => { m.dictionary[0].sha256 = '0'.repeat(64); },
    m => { m.limits.source_bytes++; },
    m => { m.top_level[0].start++; },
    m => { m.encoded_bytes++; },
  ];
  for (const [index, mutate] of mutations.entries()) {
    const directory = join(base, String(index)); await writeEvidenceArchive({ directory, value: { snapshot: { id: 1 }, second: [2, 3] }, limits: small });
    changeManifest(directory, mutate); await assert.rejects(readEvidenceArchive({ directory, selectedTopLevel: ['snapshot'] }));
  }
});

test('invalid JSON grammar and UTF8 produce INCOMPLETE archives', async t => {
  const base = sandbox(t), examples = [Buffer.from('{"x":01}'), Buffer.from('[1,]'), Buffer.from('{"x":"\\q"}'), Buffer.from([123, 34, 120, 34, 58, 34, 255, 34, 125]), Buffer.from('{"x":'), Buffer.from('{}{}')];
  for (const [index, bytes] of examples.entries()) {
    const inputPath = join(base, 'input' + index), directory = join(base, 'archive' + index); writeFileSync(inputPath, bytes);
    await assert.rejects(writeEvidenceArchiveFromJsonFile({ directory, inputPath, limits: small })); assert.equal(manifest(directory).status, 'INCOMPLETE');
  }
});

test('manifest itself rejects malformed UTF8 even without an external manifest pin', async t => {
  const directory = join(sandbox(t), 'archive'); await writeEvidenceArchive({ directory, value: { snapshot: { id: 1 } }, limits: small });
  const path = join(directory, 'manifest.json'), bytes = readFileSync(path), at = bytes.lastIndexOf(125);
  writeFileSync(path, Buffer.concat([bytes.subarray(0, at), Buffer.from(',"extra":"'), Buffer.from([255]), Buffer.from('"}\n')]));
  await assert.rejects(readEvidenceArchive({ directory }), /encoded data|encoding|UTF/i);
});
