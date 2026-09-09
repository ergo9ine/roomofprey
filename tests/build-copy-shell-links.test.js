/**
 * GATE-T01 (round 28, follow-up round 6): copyShell must keep the historical
 * async `cp` link semantics, not the sync `cpSync` switch.
 *
 * The deploy build's shell copy (scripts/build.mjs `copyShell`) used
 * `await cp(...)` (public trees with `dereference: true`; the `src/` tree
 * without it). Replacing those calls with `cpSync` is not byte-identical:
 * measured on Node v26.3.0 (scratch/review build-cmp), a junction nested
 * under `src/` is kept as a link by the async cp but recursed into and
 * copied as files by cpSync, and a file symlink nested under a `public/`
 * subdirectory is copied as content by the async cp but kept as a symlink
 * by cpSync (relative links even rewritten absolute). Chasing the 120 s
 * before-hook of tests/asset-completeness-rop123.test.js through
 * scripts/build.mjs is out of scope: the evidence-read cache in
 * tools/asset-completeness-rop123.mjs keeps that suite far below the cap
 * with the async copy restored.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, mkdir, writeFile, symlink, lstat, readFile, rm } from 'node:fs/promises';
import { runBuild } from '../scripts/build.mjs';

/** A synthetic repo root just big enough for runBuild (esbuild off). */
async function makeRoot() {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'build-copyshell-'));
  await mkdir(path.join(rootDir, 'public', 'assets'), { recursive: true });
  await mkdir(path.join(rootDir, 'public', 'assets5'), { recursive: true });
  await mkdir(path.join(rootDir, 'public', 'assets6'), { recursive: true });
  await writeFile(path.join(rootDir, 'public', 'index.html'), '<html></html>');
  await writeFile(path.join(rootDir, 'public', 'styles.css'), 'body{}');
  for (const n of ['manifest', 'sprites', 'maps', 'font', 'catalogs', 'linked-text']) {
    await writeFile(path.join(rootDir, 'public', 'assets', `${n}.json`), '{}');
  }
  await writeFile(path.join(rootDir, 'public', 'assets5', 'manifest.json'), JSON.stringify({ kind: 'stub5', files: {} }));
  await writeFile(path.join(rootDir, 'public', 'assets6', 'manifest.json'), JSON.stringify({ kind: 'stub6', files: {} }));
  await mkdir(path.join(rootDir, 'src'), { recursive: true });
  await writeFile(path.join(rootDir, 'src', 'entry.js'), '//entry');
  await writeFile(path.join(rootDir, 'src', 'app.js'), '//app');
  return rootDir;
}

test('GATE-T01: a junction nested under src/ stays a link in dist', async (t) => {
  if (process.platform !== 'win32') t.skip('junctions are Windows-specific link semantics');
  const rootDir = await makeRoot();
  try {
    const real = path.join(rootDir, 'src-real');
    await mkdir(real, { recursive: true });
    await writeFile(path.join(real, 'extra.txt'), 'EXTRA');
    await symlink(real, path.join(rootDir, 'src', 'linked'), 'junction');
    const dist = path.join(rootDir, 'dist');
    await runBuild({ rootDir, distDir: dist, quiet: true, esbuild: 'off' });
    const st = await lstat(path.join(dist, 'src', 'linked'));
    assert.equal(st.isSymbolicLink(), true, 'dist/src/linked must stay a link, not copied files');
    assert.equal(await readFile(path.join(dist, 'src', 'linked', 'extra.txt'), 'utf8'), 'EXTRA');
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test('GATE-T01: a file symlink nested under public/ is copied as content', async (t) => {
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
    await runBuild({ rootDir, distDir: dist, quiet: true, esbuild: 'off' });
    const st = await lstat(path.join(dist, 'nested', 'relink.txt'));
    assert.equal(st.isSymbolicLink(), false, 'dist/nested/relink.txt must be copied content, not a symlink');
    assert.equal(st.isFile(), true, 'dist/nested/relink.txt must be a regular file');
    assert.equal(await readFile(path.join(dist, 'nested', 'relink.txt'), 'utf8'), 'TARGET');
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});
