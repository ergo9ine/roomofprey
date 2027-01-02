/** P4-A11 — the canonical minified bundle must preserve frame class names.
 *
 *  Pack 4 dispatches at runtime on `constructor.name` (`hudFrame()` matches
 *  `'GameHud'` in src/packs/rop4/presentation/ui/front-mount.js; MenuFrame likewise).
 *  Plain `minify: true` renames those classes (GameHud -> s0), leaving
 *  `fe.frame` present but the HUD controller offline; the canonical build
 *  must therefore keep names while retaining minification + splitting.
 *
 *  This drives the real `runBuild()` over a tiny synthetic repo (the
 *  p5-build-manifest fixture pattern) and checks the *runtime* observed
 *  names of the built ESM entry — never bundle/source text. It fails with
 *  `minify: true` alone and passes once names are kept.
 *
 *  Suite by name: `node --test tests/unit/platform/rop4-bundle-names.test.js`
 *  @module tests/unit/platform/rop4-bundle-names
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { runBuild, ROP6_PH3_BUNDLE_DIR } from '../../../scripts/build.mjs';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

async function makeSyntheticRepo() {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'rop4-bundle-names-'));
  const write = async (rel, body) => {
    await mkdir(path.dirname(path.join(rootDir, rel)), { recursive: true });
    await writeFile(path.join(rootDir, rel), body);
  };
  await write('public/index.html', '<!doctype html><title>rop4-names</title><script type="module" src="src/entry.js"></script>');
  await write('public/styles.css', 'body{margin:0}');
  await write('public/manifest.webmanifest', '{"name":"rop"}');
  await write('public/sw.js', "const BUILD_ID = '__ROP_BUILD_ID__';\nconst PRECACHE = __ROP_PRECACHE__;\n");
  // Frame classes in their own module, as in the real pack-4 bundle, so the
  // minifier renames the cross-module bindings exactly as it did GameHud->s0.
  await write('src/packs/rop4/frames.js', [
    "export class GameHud { constructor() { this.role = 'hud'; } }",
    "export class MenuFrame { constructor() { this.role = 'menu'; } }",
    '',
  ].join('\n'));
  // The entry exposes live instances/constructor callers and a frontmount-
  // shaped dispatch that recognises the HUD purely by constructor.name.
  await write('src/entry.js', [
    "import { GameHud, MenuFrame } from './packs/rop4/frames.js';",
    'export { GameHud, MenuFrame };',
    'export const hud = new GameHud();',
    'export const menu = new MenuFrame();',
    "export function hudFrame(frame) { return frame?.constructor?.name === 'GameHud' ? frame : null; }",
    'export function frameName(frame) { return frame?.constructor?.name ?? null; }',
    '',
  ].join('\n'));
  await write('src/packs/rop1/index.js', 'export async function bootPack1() { return { pack: 1 }; }\n');
  for (const name of ['manifest.json', 'sprites.json', 'maps.json', 'font.json', 'catalogs.json', 'linked-text.json']) {
    await write(`public/assets/${name}`, `{"f":"${name}"}`);
  }
  await write('public/assets2/manifest.json', '{"pack":2}');
  await write('public/assets2/audio/bgm.ogg', 'ogg2');
  const pin = (text) => {
    const buf = Buffer.from(text);
    return { buf, rec: { bytes: buf.length, sha256: sha(buf) } };
  };
  const c5 = pin('pack5-container');
  await write('public/assets5/containers/c1.png', c5.buf);
  await write('public/assets5/manifest.json', JSON.stringify({
    kind: 'rop5.manifest',
    files: { 'containers/c1.png': c5.rec },
    delivery: { containerDir: 'containers/', hotSets: [] },
  }));
  const c6 = pin('pack6-container');
  const a6 = pin('pack6-mp3');
  await write('public/assets6/containers/c1.png', c6.buf);
  await write('public/assets6/audio/a1.mp3', a6.buf);
  await write('public/assets6/manifest.json', JSON.stringify({
    kind: 'rop6.manifest',
    counts: { fttContainers: 1, imageSets: 1, nonPng: { mp3: 1 } },
    delivery: { containerDir: 'containers/', hotSets: [] },
    refused: [],
    files: {
      'containers/c1.png': c6.rec,
      'audio/a1.mp3': a6.rec,
    },
  }));
  return rootDir;
}

test('P4-A11: canonical runBuild() bundle preserves GameHud/MenuFrame constructor names at runtime', { timeout: 120_000 }, async () => {
  const rootDir = await makeSyntheticRepo();
  const distDir = path.join(rootDir, 'dist');
  try {
    const report = await runBuild({ rootDir, distDir, quiet: true });
    assert.equal(report.bundled, true, 'canonical build bundles');

    // Load/execute the built minified ESM entry as a runtime caller would.
    const mod = await import(pathToFileURL(path.join(distDir, ROP6_PH3_BUNDLE_DIR, report.bundle.entryFile)).href);

    // Names observed on the instances the bundle itself created.
    assert.equal(mod.hud.constructor.name, 'GameHud', 'bundled GameHud instance keeps its constructor.name (P4-A11)');
    assert.equal(mod.menu.constructor.name, 'MenuFrame', 'bundled MenuFrame instance keeps its constructor.name (P4-A11)');
    // Names observed on fresh instances constructed by this caller.
    assert.equal(new mod.GameHud().constructor.name, 'GameHud');
    assert.equal(new mod.MenuFrame().constructor.name, 'MenuFrame');
    // Name dispatch inside the bundle, in the shape of frontmount.hudFrame().
    assert.equal(mod.hudFrame(mod.hud), mod.hud, 'hudFrame() recognises the bundled GameHud — the HUD controller must come online');
    assert.equal(mod.hudFrame(mod.menu), null, 'hudFrame() does not mistake MenuFrame for GameHud');
    assert.equal(mod.frameName(mod.menu), 'MenuFrame');
    assert.equal(mod.frameName(mod.hud), 'GameHud');
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});
