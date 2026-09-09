import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadManifest, groupChildren, applyPngColorkey, stripPngTrns, bgmName, bgmAudio,
} from '../src/resources/assets.js';

const manifestJson = {
  schemaVersion: 1,
  records: [
    { name: 'p/RMI', imageIds: ['aaa', 'bbb', 'aaa'] },
    { name: 'mt/_IMG_M_00', imageIds: ['ccc'] },
  ],
  images: [
    { id: 'aaa', src: '/assets/images/aaa.png', width: 8, height: 8, format: 'png', occurrences: [] },
    { id: 'bbb', src: '/assets/images/bbb.png', width: 8, height: 8, format: 'png', occurrences: [] },
    { id: 'ccc', src: '/assets/images/ccc.png', width: 8, height: 8, format: 'png', occurrences: [] },
  ],
  audio: [{ name: 'snd/_S_BG_01.ogg', src: '/assets/audio/01.ogg' }],
};

test('group children keep manifest order with duplicates intact', () => {
  const manifest = loadManifest(manifestJson);
  assert.deepEqual(groupChildren(manifest, 'p/RMI').map((c) => c.id), ['aaa', 'bbb', 'aaa']);
  assert.throws(() => groupChildren(manifest, 'missing'), /unknown record/);
});

test('PNG key ignores source alpha: magenta out, everything else opaque', () => {
  const pixels = new Uint8ClampedArray([
    255, 0, 255, 255,
    0, 0, 0, 255,
    255, 255, 255, 0,
    10, 20, 30, 128,
  ]);
  applyPngColorkey(pixels);
  assert.equal(pixels[3], 0);
  assert.equal(pixels[7], 255);
  assert.equal(pixels[11], 255);
  assert.equal(pixels[15], 255);
  assert.throws(() => applyPngColorkey(new Uint8Array([1, 2, 3])), TypeError);
});

test('tRNS is removed before decode, other chunks untouched', () => {
  const hex = '89504e470d0a1a0a0000000d4948445200000002000000010803000000c3fc8fb8'
    + '00000006504c5445ff00ff0000009fa614f20000000274524e5300ff5b9122b5'
    + '0000000b49444154789c636060040000040002bf7a3f4a0000000049454e44ae426082';
  const bytes = Uint8Array.from(Buffer.from(hex, 'hex'));
  const { bytes: stripped, stripped: count } = stripPngTrns(bytes);
  assert.equal(count, 1);
  assert.equal(stripped.length, bytes.length - 14);
  const text = Buffer.from(stripped).toString('hex');
  assert.ok(!text.includes('74524e53'));
  assert.ok(text.startsWith('89504e470d0a1a0a'));
  assert.ok(text.endsWith('49454e44ae426082'));
  assert.throws(() => stripPngTrns(Uint8Array.of(1, 2, 3)), /signature/);
});

test('BGM names follow the snd pattern with explicit misses', () => {
  const manifest = loadManifest(manifestJson);
  assert.equal(bgmName(1), 'snd/_S_BG_01.ogg');
  assert.equal(bgmAudio(manifest, 1).src, '/assets/audio/01.ogg');
  assert.equal(bgmAudio(manifest, 9), null);
});
