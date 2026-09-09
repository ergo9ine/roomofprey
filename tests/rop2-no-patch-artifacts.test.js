/** P2L3-UNREL — the pack-2 landing must not ship patch reject artifacts.
 *
 *  src/render/rop2/secondary.js.rej and src/render/rop2/title.js.rej were
 *  left behind by an interrupted `git apply` (they are not imported by any
 *  module and the hunks they contain are already present in the live
 *  sources). They are landing noise, not APK behaviour: no native rule is
 *  involved, so the check simply keeps the source tree importable/clean.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

test('P2L3-UNREL: no .rej/.orig patch artifacts under src/', () => {
  const artifacts = walk(path.join(ROOT, 'src'))
    .filter((file) => /\.(rej|orig)$/i.test(file))
    .map((file) => path.relative(ROOT, file).replaceAll('\\', '/'));
  assert.deepEqual(artifacts, [], `patch artifacts must not land: ${artifacts.join(', ')}`);
});

test('P2L3d1-UNREL: no orphan rop2StepMainFrameWord JSDoc in src/app.js', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.equal(
    appSrc.includes('the process frame word steps at the head of'),
    false,
    'orphan rop2StepMainFrameWord JSDoc comment block must be removed from src/app.js'
  );
});

test('P2L3d1-UNREL: collection-hub tick() retains GameMenu_drawBack modulo-3 native comment', () => {
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop2', 'host', 'collection-hub.js'), 'utf8');
  assert.ok(
    hubSrc.includes('GameMenu_drawBack @0x47fd4 sources:') &&
    hubSrc.includes('0x48104-0x48144 takes') &&
    hubSrc.includes('modulo 3'),
    'collection-hub.js tick() must retain the 8-line GameMenu_drawBack modulo-3 native citation comment'
  );
  assert.equal(
    hubSrc.includes('// S07-01: one frame per admitted slice when custom gameplay speed persists'),
    false,
    'S07-01 replacement comment must not overwrite native citation in collection-hub.js'
  );
});

test('P2L3d1-UNREL: title tick() retains S18-17 200 ms connecting clock comment', () => {
  const titleSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop2', 'host', 'title.js'), 'utf8');
  assert.ok(
    titleSrc.includes('// S18-17: Network_Connect @0x6a000 selects the 5 FPS (200 ms) net') &&
    titleSrc.includes('@0x693dc restores the 50 ms menu cadence'),
    'title.js tick() must retain the S18-17 comment explaining the 200 ms connecting clock'
  );
  assert.equal(
    titleSrc.includes('// S07-01: each timerCB callback (@0x68c60) runs exactly one Process'),
    false,
    'S07-01 replacement text must not overwrite S18-17 connecting clock comment in title.js'
  );
});



