import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COMMAND = join(ROOT, 'tools/rop-audit/source-fingerprint.mjs');

test('source fingerprint covers guest3.arm32, native packaged data, mirrors, and changed assets', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'rop-audit-fingerprint-'));
  const git = (...args) => {
    const result = spawnSync('git', ['-C', fixture, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
  };
  const measure = () => {
    const result = spawnSync(process.execPath, [COMMAND, '--root', fixture, '--pack', '3'], {
      encoding: 'utf8', windowsHide: true,
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  try {
    git('init', '--quiet');
    writeFileSync(join(fixture, '.gitignore'), '.analysis/\npublic/assets3/\n');
    git('add', '.gitignore');
    git('-c', 'user.name=Audit fixture', '-c', 'user.email=audit@example.invalid',
      '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'isolated fixture');
    for (const dir of ['.analysis/rop3/native', '.analysis/rop3/analysis/records', '.analysis/rop4/native', 'public/assets3']) {
      mkdirSync(join(fixture, dir), { recursive: true });
    }
    const guest = join(fixture, '.analysis/rop3/native/guest3.arm32');
    const mirror = join(fixture, '.analysis/rop4/native/libroomofprey3.arm32');
    const asset = join(fixture, 'public/assets3/tiny.bin');
    const packagedData = join(fixture, '.analysis/rop3/native/guest-data.bin');
    const archiveRecord = join(fixture, '.analysis/rop3/analysis/records/0000.bin');
    writeFileSync(guest, 'native A');
    writeFileSync(mirror, 'mirror A');
    writeFileSync(asset, 'asset A');
    writeFileSync(packagedData, 'data A');
    writeFileSync(archiveRecord, 'record A');
    const first = measure();
    assert.equal(measure().fingerprint, first.fingerprint);
    assert.equal(first.ignored_input_files, 5);
    writeFileSync(guest, 'native B');
    const nativeChanged = measure();
    assert.notEqual(nativeChanged.fingerprint, first.fingerprint);
    writeFileSync(mirror, 'mirror B');
    const mirrorChanged = measure();
    assert.notEqual(mirrorChanged.fingerprint, nativeChanged.fingerprint);
    writeFileSync(asset, 'asset B');
    const assetChanged = measure();
    assert.notEqual(assetChanged.fingerprint, mirrorChanged.fingerprint);
    writeFileSync(packagedData, 'data B');
    const packagedChanged = measure();
    assert.notEqual(packagedChanged.fingerprint, assetChanged.fingerprint);
    writeFileSync(archiveRecord, 'record B');
    assert.notEqual(measure().fingerprint, packagedChanged.fingerprint);
  } finally {
    // Exact disposable path returned by mkdtempSync; never a repository path.
    rmSync(fixture, { recursive: true, force: true });
  }
});
