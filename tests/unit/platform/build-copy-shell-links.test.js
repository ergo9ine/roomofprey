/**
 * GATE-T01 (updated for Phase 5 canonical esbuild single-bundle build):
 * copyShell keeps async `cp(..., { recursive: true, dereference: true })` so
 * file symlinks under `public/` are dereferenced and copied as regular content,
 * while wholesale copying of `src/` into `dist/src/` is permanently retired
 * (even when a junction exists under `src/`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, mkdir, writeFile, symlink, lstat, readFile, rm } from 'node:fs/promises';
import { runBuild } from '../../../scripts/build.mjs';

/** A synthetic repo root matching the canonical bundled shell contract. */
async function makeRoot() {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'build-copyshell-'));
  await mkdir(path.join(rootDir, 'public', 'assets'), { recursive: true });
  await mkdir(path.join(rootDir, 'public', 'assets5'), { recursive: true });
  await mkdir(path.join(rootDir, 'public', 'assets6'), { recursive: true });
  await writeFile(
    path.join(rootDir, 'public', 'index.html'),
    '<!doctype html><html><head></head><body><script type="module" src="src/entry.js"></script></body></html>',
  );
  await writeFile(path.join(rootDir, 'public', 'styles.css'), 'body{}');
  await writeFile(
    path.join(rootDir, 'public', 'sw.js'),
    "const BUILD_ID = '__ROP_BUILD_ID__';\nconst PRECACHE = __ROP_PRECACHE__;\n",
  );
  for (const n of ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text']) {
    await writeFile(path.join(rootDir, 'public', 'assets', `${n}.json`), '{}');
  }
  await writeFile(path.join(rootDir, 'public', 'assets5', 'manifest.json'), JSON.stringify({ kind: 'stub5', files: {} }));
  await writeFile(path.join(rootDir, 'public', 'assets6', 'manifest.json'), JSON.stringify({ kind: 'stub6', files: {} }));
  await mkdir(path.join(rootDir, 'src', 'packs', 'rop1'), { recursive: true });
  await writeFile(path.join(rootDir, 'src', 'entry.js'), 'export const entry = 1;\nawait import("./packs/rop1/index.js");\n');
  await writeFile(
    path.join(rootDir, 'src', 'packs', 'rop1', 'index.js'),
    'export async function bootPack1() { return { pack: 1 }; }\n',
  );
  return rootDir;
}

test('GATE-T01: dist/src/ is never created even when a junction exists under src/', async (t) => {
  if (process.platform !== 'win32') t.skip('junctions are Windows-specific link semantics');
  const rootDir = await makeRoot();
  try {
    const real = path.join(rootDir, 'src-real');
    await mkdir(real, { recursive: true });
    await writeFile(path.join(real, 'extra.txt'), 'EXTRA');
    await symlink(real, path.join(rootDir, 'src', 'linked'), 'junction');
    const dist = path.join(rootDir, 'dist');
    const report = await runBuild({ rootDir, distDir: dist, quiet: true });
    assert.equal(report.bundled, true, 'canonical build always bundles');
    assert.equal(fs.existsSync(path.join(dist, 'src')), false, 'dist/src/ must not exist in canonical build');
    assert.equal(fs.existsSync(path.join(dist, 'b', report.bundle.entryFile)), true, 'bundled entry ships under dist/b/');
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test('GATE-T01: a file symlink nested under public/ is copied as content (dereferenced)', async (t) => {
  const rootDir = await makeRoot();
  try {
    await mkdir(path.join(rootDir, 'public', 'nested'), { recursive: true });
    await writeFile(path.join(rootDir, 'public', 'nested', 'target.txt'), 'TARGET');
    try {
      await symlink('target.txt', path.join(rootDir, 'public', 'nested', 'relink.txt'), 'file');
    } catch (e) {
      if (e.code === 'EPERM' || e.code === 'EACCES') t.skip(`file symlinks need privilege on this host (${e.code})`);
      else throw e;
    }
    const dist = path.join(rootDir, 'dist');
    const report = await runBuild({ rootDir, distDir: dist, quiet: true });
    assert.equal(report.bundled, true);
    assert.equal(fs.existsSync(path.join(dist, 'src')), false, 'dist/src/ must not exist');
    const st = await lstat(path.join(dist, 'nested', 'relink.txt'));
    assert.equal(st.isSymbolicLink(), false, 'dist/nested/relink.txt must be copied content, not a symlink');
    assert.equal(st.isFile(), true, 'dist/nested/relink.txt must be a regular file');
    assert.equal(await readFile(path.join(dist, 'nested', 'relink.txt'), 'utf8'), 'TARGET');
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});
