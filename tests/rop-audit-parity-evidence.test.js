import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { mkdtempSync, writeFileSync, realpathSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { decodePng, pixelDifference, inspectTerminal, verifySavedPictures, createEvidenceBudget, digest } from '../tools/rop-audit/rop1-parity-evidence.mjs';
function crc(b) { let c = 0xffffffff; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, b.length - 4)), b.length - 4); return b; }
function png(filter = 0, pixel = [8, 4, 8, 255]) {
  const h = Buffer.alloc(13); h.writeUInt32BE(1); h.writeUInt32BE(1, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', h), chunk('IDAT', deflateSync(Buffer.from([filter, ...pixel]))), chunk('IEND', Buffer.alloc(0))]);
}
test('independent PNG decoder preserves exact RGBA through all five filters', () => {
  for (let f = 0; f < 5; f++) assert.deepEqual([...decodePng(png(f)).rgba], [8, 4, 8, 255]);
});
test('CRC, unsupported filters and trailing data fail closed', () => {
  const b = png(); b[35] ^= 1; assert.throws(() => decodePng(b));
  assert.throws(() => decodePng(png(5))); assert.throws(() => decodePng(Buffer.concat([png(), Buffer.from([0])])));
});
test('RGB565 equality cannot erase lower RGBA channel or alpha differences', () => {
  assert.deepEqual(pixelDifference(Buffer.from([8, 4, 8, 255]), Buffer.from([9, 5, 9, 255])), { rgba_different_pixels: 1, rgb565_different_pixels: 0, alpha_different_pixels: 0 });
  assert.deepEqual(pixelDifference(Buffer.from([8, 4, 8, 255]), Buffer.from([8, 4, 8, 254])), { rgba_different_pixels: 1, rgb565_different_pixels: 1, alpha_different_pixels: 1 });
});
function terminal() { return { exit_code: 0, primary_wait: 0, signal: null, assignedBeforeResume: true, resumed: true, fullRaw: true, overflow: false, spawn_error: null, setup_error: null, errors: [], stop_reasons: [], worker: 'worker', worker_argv: ['--output', 'result'], cleanup: { status: 'OBSERVED_SETTLED', zero_query: { activeProcesses: 0, assignedProcesses: 0, livePids: [] }, rawReadersSettled: true, watchdogSettled: true, jobClosed: true, close_errors: [] } }; }
test('terminal acceptance requires exact integer exit, owned-tree settlement and raw closure', () => {
  assert.equal(inspectTerminal(terminal(), 'worker', ['--output', 'result']), 0);
  for (const patch of [{ exit_code: null }, { exit_code: '0' }, { fullRaw: false }, { overflow: true }, { signal: 'UNKNOWN' }, { errors: ['failure'] }]) assert.throws(() => inspectTerminal({ ...terminal(), ...patch }, 'worker', ['--output', 'result']));
  const t = terminal(); t.cleanup.zero_query.activeProcesses = 1; assert.throws(() => inspectTerminal(t, 'worker', ['--output', 'result']));
});
test('no saved frames grants zero pixel verification, never full-frame proof', () => {
  const r = verifySavedPictures({ cases: [] }, '.'); assert.equal(r.verified_png_pairs, 0); assert.equal(r.all_frames_independently_verified, false); assert.equal(r.physical_android_rgba, 'NOT_PROVEN');
});

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'rop1-png-cache-')));
  t.after(() => { const base = realpathSync(tmpdir()); assert.ok(dir.startsWith(base + sep) && dir.slice(base.length + 1).startsWith('rop1-png-cache-')); rmSync(dir, { recursive: true }); });
  return dir;
}
function shot(dir, name, bytes = png()) {
  const original = join(dir, name + '-n.png'), web = join(dir, name + '-w.png');
  writeFileSync(original, bytes); writeFileSync(web, bytes);
  return { index: 0, original, web, original_sha256: digest(bytes), web_sha256: digest(bytes) };
}
test('row-shaped saved pictures use SHA-bound decoded reuse within an unchanged cap', t => {
  const dir = fixture(t), s = shot(dir, 'a'), budget = createEvidenceBudget();
  budget.limits.decoded_bytes = 4;
  const result = { rows: [{ screenshots: s }] };
  assert.equal(verifySavedPictures(result, dir, budget).verified_png_pairs, 1);
  assert.equal(verifySavedPictures(result, dir, budget).verified_png_pairs, 1);
  assert.equal(budget.decoded_bytes, 4); assert.equal(budget.decode_cache_hits, 3);
  assert.equal(budget.decoded.size, 1); assert.equal(budget.pairs, 2);
});
test('same pathname with changed bytes is rejected before a decoded cache hit', t => {
  const dir = fixture(t), s = shot(dir, 'a'), budget = createEvidenceBudget();
  verifySavedPictures({ rows: [{ screenshots: s }] }, dir, budget);
  writeFileSync(s.original, png(0, [9, 4, 8, 255]));
  const hits = budget.decode_cache_hits;
  assert.throws(() => verifySavedPictures({ rows: [{ screenshots: s }] }, dir, budget), /Evidence SHA changed/);
  assert.equal(budget.decode_cache_hits, hits);
});
test('byte-distinct decoded frames still fail the cumulative decoded cap', t => {
  const dir = fixture(t), a = shot(dir, 'a'), b = shot(dir, 'b', png(0, [9, 4, 8, 255])), budget = createEvidenceBudget();
  budget.limits.decoded_bytes = 4;
  verifySavedPictures({ rows: [{ screenshots: a }] }, dir, budget);
  assert.throws(() => verifySavedPictures({ rows: [{ screenshots: b }] }, dir, budget), /decoded-byte cap/);
  assert.equal(budget.decoded_bytes, 4); assert.equal(budget.decoded.size, 1);
});
