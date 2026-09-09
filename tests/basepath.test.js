/** Site-base URL plumbing: root and project-subpath deployments. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadManifest, siteBaseFromUrl, resolveAssetSrc,
} from '../src/resources/assets.js';

const manifestJson = {
  schemaVersion: 1,
  records: [{ name: 'mt/_IMG_M_00', imageIds: ['aaa'] }],
  images: [
    { id: 'aaa', src: '/assets/images/aaa.png', width: 8, height: 8, format: 'png', occurrences: [] },
  ],
  audio: [{ name: 'snd/_S_BG_01.ogg', src: '/assets/audio/01.ogg' }],
};

test('site base is the page directory, always slash-terminated', () => {
  assert.equal(siteBaseFromUrl('https://user.github.io/roomofprey/'), '/roomofprey/');
  assert.equal(siteBaseFromUrl('https://user.github.io/roomofprey/index.html'), '/roomofprey/');
  assert.equal(siteBaseFromUrl('https://user.github.io/'), '/');
  assert.equal(siteBaseFromUrl('https://user.github.io/index.html'), '/');
  assert.equal(siteBaseFromUrl('http://127.0.0.1:4180/'), '/');
  assert.equal(siteBaseFromUrl('http://127.0.0.1:4181/roomofprey/?inspect=1#x'), '/roomofprey/');
  assert.equal(siteBaseFromUrl('not a url at all ???'), '/');
});

test('only leading-slash provenance paths are rebased', () => {
  assert.equal(resolveAssetSrc('/assets/images/a.png', '/roomofprey/'), '/roomofprey/assets/images/a.png');
  assert.equal(resolveAssetSrc('/assets/images/a.png', '/'), '/assets/images/a.png');
  assert.equal(resolveAssetSrc('/assets/images/a.png', '/roomofprey'), '/roomofprey/assets/images/a.png');
  assert.equal(resolveAssetSrc('assets/images/a.png', '/roomofprey/'), 'assets/images/a.png');
  assert.equal(resolveAssetSrc('https://cdn.example/x.png', '/roomofprey/'), 'https://cdn.example/x.png');
  assert.equal(resolveAssetSrc('data:image/png;base64,AA==', '/roomofprey/'), 'data:image/png;base64,AA==');
  assert.equal(resolveAssetSrc('blob:https://x/y', '/roomofprey/'), 'blob:https://x/y');
  assert.equal(resolveAssetSrc(null, '/roomofprey/'), null);
});

test('loadManifest rebases media URLs without touching provenance', () => {
  const subpath = loadManifest(manifestJson, { base: '/roomofprey/' });
  assert.equal(subpath.siteBase, '/roomofprey/');
  assert.equal(subpath.imageById.get('aaa').src, '/roomofprey/assets/images/aaa.png');
  assert.equal(subpath.audioByName.get('snd/_S_BG_01.ogg').src, '/roomofprey/assets/audio/01.ogg');
  // Extraction provenance is preserved verbatim.
  assert.equal(manifestJson.images[0].src, '/assets/images/aaa.png');
  assert.equal(subpath.raw, manifestJson);
  const root = loadManifest(manifestJson, { base: '/' });
  assert.equal(root.imageById.get('aaa').src, '/assets/images/aaa.png');
  // No DOM in tests: default base leaves root-absolute URLs unchanged.
  const fallback = loadManifest(manifestJson);
  assert.equal(fallback.siteBase, '/');
  assert.equal(fallback.imageById.get('aaa').src, '/assets/images/aaa.png');
});
