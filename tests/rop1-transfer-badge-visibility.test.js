// Saved route row7 has a hidden item cursor and a still-active transfer
// recipient. These tests cover the actual host gate, independently of the
// already-tested badge renderer coordinates; they are not a new APK run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { loadCatalogs, getProfileName } from '../src/resources/catalogs.js';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, [...HOST_NAMES, 'cursorForSnapshot']);
const modules = await loadDialogueChoiceModules(root);
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));

function make(candidate = host) {
  const h = makeDialogueChoiceHost(candidate, modules, { opcode: 37 });
  Object.assign(h.ctx, { catalogs, getProfileName });
  // The harness ordinarily doubles cursorForSnapshot; install the actual
  // app function so its visible=false early return is also exercised.
  vm.runInContext(extractHostFunctions(source, ['cursorForSnapshot']).source, h.ctx);
  const snap = h.session.snapshot();
  snap.useData = [0, 0, 1]; snap.cursor = { ...snap.cursor, type: 1, visible: false };
  return { ...h, snap };
}

test('original drawMap tests recipient/type/selection after cursor drawing, independently of visibility', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(createHash('sha256').update(n.read(325404, 3448)).digest('hex'),
    '679422ffbc14057c2f473842e1ce0701ac35705c7804b85a6fc3658ea6009141');
  for (const [at, bytes] of [
    [0x4fb38, 'd683ffeb'], // Cursor_drawCursor returns before badge predicate
    [0x4fb44, '0230d3e5'], [0x4fb48, '013083e2'], [0x4fb4c, 'ff3003e2'],
    [0x4fb50, '010053e3'], [0x4fb54, '0200009a'],
    [0x4fb58, '5181ffeb'], [0x4fb5c, '010050e3'], [0x4fb60, 'bd01000a'],
    [0x50268, '010073e3'], [0x5026c, '3cfeff0a'], [0x50270, 'd1fcffeb'],
  ]) assert.equal(n.read(at, 4).toString('hex'), bytes, at.toString(16));
});

test('actual scene keeps the transfer badge when the cursor itself is hidden', () => {
  const h = make(), before = JSON.stringify(h.snap);
  const scene = h.ctx.buildSceneState(h.snap);
  assert.equal(scene.map.cursor, null);
  assert.equal(scene.badge.name, '김주환');
  assert.equal(scene.badge.image.url.includes('3bdd51f7ec0ae1e2e79b43f7daa52061f5d93715fca79fae10ca5e455f6f8882'), true);
  assert.equal(JSON.stringify(h.snap), before, 'scene building cannot change selection or visibility');
});

test('invalid transfer selection, ordinary cursor and skipMap still suppress the badge', () => {
  for (const change of ['recipient', 'selection', 'type', 'skipMap', 'missing']) {
    const h = make();
    if (change === 'recipient') h.snap.useData[2] = 0;
    if (change === 'selection') h.snap.useData[0] = -1;
    if (change === 'type') h.snap.cursor.type = 0;
    if (change === 'skipMap') h.snap.dialogue.mode = 2;
    if (change === 'missing') h.snap.useData = null;
    assert.equal(h.ctx.buildSceneState(h.snap).badge, null, change);
  }
});

test('negative old cursor-visibility gate drops the proven hidden-cursor badge', () => {
  const needle = 'useData[0] >= 0 && !(layout?.skipMap)';
  assert.equal(host.source.split(needle).length, 2);
  const bad = { ...host, source: host.source.replace(needle, 'useData[0] >= 0 && roomCursor !== null && !(layout?.skipMap)') };
  const h = make(bad);
  assert.equal(h.ctx.buildSceneState(h.snap).badge, null);
});
