import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareBytes, parseLinkedBank, parseNameCatalog } from '../tools/rop-audit/rop1-byte-corpus-fast-audit.mjs';

test('byte corpus comparison identifies a changed original byte at its exact offset', () => {
  const original = Buffer.from([0, 1, 2, 3, 255]);
  const served = Buffer.from([0, 1, 2, 4, 255]);
  const result = compareBytes(original, served);
  assert.equal(result.equal, false);
  assert.equal(result.first_different_byte, 3);
  assert.equal(result.differences, 1);
  assert.notEqual(result.original_sha256, result.served_sha256);
});

test('byte corpus comparison includes missing and appended bytes in the difference count', () => {
  const original = Buffer.from([1, 2, 3]);
  const served = Buffer.from([1, 2, 3, 4, 5]);
  assert.deepEqual([compareBytes(original, served).first_different_byte, compareBytes(original, served).differences], [3, 2]);
  assert.equal(compareBytes(original, Buffer.from(original)).equal, true);
});

test('linked bank parser rejects a lost terminator at the exact entry', () => {
  const bank = Buffer.from([8, 0, 1, 0, 6, 0, 65, 0]);
  assert.equal(parseLinkedBank(bank, 'test').entries[0].text, 'A');
  bank[7] = 66;
  assert.throws(() => parseLinkedBank(bank, 'test'), /test\[0\]: NUL/);
});

test('name catalog parser checks every source name hash and consumes all bytes', () => {
  const name = Buffer.from('a/x\0');
  const bytes = Buffer.concat([Buffer.from([1, 0, 0, 0]), name]);
  const hash = [...name.subarray(0, -1)].reduce((n, byte) => (Math.imul(n, 33) + byte) >>> 0, 5381);
  assert.equal(parseNameCatalog(bytes, new Set([hash])).count, 1);
  assert.throws(() => parseNameCatalog(Buffer.concat([bytes, Buffer.from([0])]), new Set([hash])), /exact EOF/);
});
